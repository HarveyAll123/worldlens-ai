"""Build close-zoom sea masks from *unsplit*, full-resolution OSM WGS84 land.

Run python scripts/build-detail-land.py with NumPy and Shapely 2 installed.
The small-scale and lake layers are still produced by scripts/build-land.ts.
https://osmdata.openstreetmap.de/data/land-polygons.html

Each mixed level-5 cell is one gzip stream. WLD1 precedes 64 level-8
subcells, west to east within rows ordered from south to north. All values
are unsigned base-128 varints. Each subcell starts with 0 (sea), 1 (land),
or ring count + 1. A ring gives its point count and then signed zigzag
lon/lat pairs. The first point is absolute and later points are deltas.
Rings close implicitly. Use even-odd fill for islands and interior water.
"""

import gzip
import json
import math
import os
import shutil
import struct
import time
import urllib.request
import zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import shapely


ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("OSM_LAND_CACHE_DIR", ROOT / "node_modules/.cache/osm-land"))
OUT = ROOT / "apps/web/public/data/land-detail"
SOURCE = "https://osmdata.openstreetmap.de/download/land-polygons-complete-4326.zip"
LEVEL, SUBLEVEL = 5, 8
WIDTH = 1 << (SUBLEVEL - LEVEL)
COLS, ROWS = 2 << LEVEL, 1 << LEVEL
DEG = 180 / (1 << SUBLEVEL)
SCALE = 100_000
MARGIN = 0.001
SEA, LAND = b"\x00", b"\x01"


def archive():
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / SOURCE.split("/")[-1]
    if not target.exists():
        temp = target.with_suffix(".download")
        with urllib.request.urlopen(SOURCE, timeout=120) as response, temp.open("wb") as f:
            shutil.copyfileobj(response, f, 1024 * 1024)
        with zipfile.ZipFile(temp) as z:
            if z.testzip():
                raise ValueError("Damaged coastline download")
        temp.replace(target)
    return target


def polygons(data):
    """Walk the polygon SHP records. Coordinate arrays view the original bytes."""
    if struct.unpack_from(">I", data)[0] != 9994 or struct.unpack_from("<I", data, 32)[0] != 5:
        raise ValueError("Expected an ESRI Polygon shapefile")
    pos = 100
    while pos < len(data):
        size = struct.unpack_from(">I", data, pos + 4)[0] * 2
        start = pos + 8
        pos = start + size
        if not struct.unpack_from("<I", data, start)[0]:
            continue
        west, south, east, north, count, n = struct.unpack_from("<4dII", data, start + 4)
        parts = start + 44
        xy = np.frombuffer(data, "<f8", 2 * n, parts + 4 * count).reshape(-1, 2)
        if count == 1:
            rings = [xy]
        else:
            offsets = np.frombuffer(data, "<i4", count, parts)
            rings = np.split(xy, offsets[1:])
        yield (west, south, east, north), rings


def tile_range(bounds):
    w, s, e, n = bounds
    return (
        max(0, math.floor((w + 180 - MARGIN) / DEG)),
        max(0, math.floor((s + 90 - MARGIN) / DEG)),
        min(COLS * WIDTH, math.floor((e + 180 + MARGIN) / DEG) + 1),
        min(ROWS * WIDTH, math.floor((n + 90 + MARGIN) / DEG) + 1),
    )


def rectangle(x, y, x1, y1):
    return (
        x * DEG - 180 - MARGIN, y * DEG - 90 - MARGIN,
        x1 * DEG - 180 + MARGIN, y1 * DEG - 90 + MARGIN,
    )


def partition(geometry, bounds, cells):
    """Subdivide large land masses before intersecting with individual cells.

    Every cut lies outside the visible tile. Retaining the original vertices
    instead of simplifying each clipped ring keeps the seams aligned.
    """
    x, y, x1, y1 = bounds
    if x1 == x + 1 and y1 == y + 1:
        for polygon in shapely.get_parts(geometry):
            for ring in shapely.get_rings(polygon):
                cells[x, y].append(shapely.get_coordinates(ring))
        return
    xs = [x, (x + x1) // 2, x1] if x1 > x + 1 else [x, x1]
    ys = [y, (y + y1) // 2, y1] if y1 > y + 1 else [y, y1]
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(ys, ys[1:]):
            region = rectangle(a, c, b, d)
            child = shapely.clip_by_rect(geometry, *region)
            if child.is_empty:
                continue
            # A rectangle covering the entire branch needs no further cuts.
            if (shapely.get_num_coordinates(child) == 5 and
                    abs(child.area - (region[2] - region[0]) * (region[3] - region[1])) < 1e-10):
                for i in range(a, b):
                    for j in range(c, d):
                        cells[i, j].append(None)
            else:
                partition(child, (a, c, b, d), cells)


def group_rings(data):
    cells = defaultdict(list)
    for bounds, rings in polygons(data):
        x, y, x1, y1 = tile_range(bounds)
        if x1 == x + 1 and y1 == y + 1:
            cells[x, y].extend(rings)
        else:
            # The unsplit OSM product has one exterior per record, then its
            # holes. Intersecting them together preserves inland waters.
            polygon = shapely.Polygon(rings[0], rings[1:])
            partition(polygon, (x, y, x1, y1), cells)
    return cells


def varints(numbers):
    """Pack long coordinate streams in bulk. Most deltas fit in one byte."""
    remaining = numbers
    extra = (numbers >= 128).astype(np.int32)
    for limit in (1 << 14, 1 << 21, 1 << 28):
        extra += numbers >= limit
    offsets = np.cumsum(extra, dtype=np.int32)
    out = np.empty(numbers.size + int(offsets[-1]), dtype=np.uint8)
    ix = np.arange(numbers.size, dtype=np.int32) + offsets - extra
    while remaining.size:
        more = remaining >= 128
        out[ix] = (remaining & 127) | (more.astype(np.uint8) << 7)
        ix = ix[more] + 1
        remaining = remaining[more] >> 7
    return out.tobytes()


def encode_cell(rings):
    if not rings:
        return SEA
    if any(ring is None for ring in rings):
        return LAND
    # Strip closure, quantize only once, and remove adjacent duplicate
    # points. Drop only rings that collapse at this precision.
    sizes = np.fromiter((len(r) - 1 for r in rings), np.int32)
    starts = np.cumsum(sizes) - sizes
    xy = np.rint(np.concatenate([r[:-1] for r in rings]) * SCALE).astype(np.int32)
    different = np.any(xy != np.roll(xy, 1, axis=0), axis=1)
    different[starts] = True
    sizes = np.add.reduceat(different, starts)
    xy = xy[different]
    starts = np.cumsum(sizes) - sizes
    last = starts + sizes - 1
    keep = np.ones(len(xy), dtype=bool)
    keep[last] = np.any(xy[last] != xy[starts], axis=1)
    sizes -= ~keep[last]
    # Use 64-bit products for absolute lon/lat. Test before dropping the
    # repeated closure, which contributes zero to the shoelace sum.
    x, y = xy.astype(np.int64).T
    edge = x * np.roll(y, -1) - y * np.roll(x, -1)
    edge[last] = x[last] * y[starts] - y[last] * x[starts]
    valid = (sizes >= 3) & (np.add.reduceat(edge, starts) != 0)
    if not np.any(valid):
        return SEA
    keep &= np.repeat(valid, np.diff(np.append(starts, len(xy))))
    xy = xy[keep]
    sizes = sizes[valid]
    starts = np.cumsum(sizes) - sizes
    delta = xy - np.roll(xy, 1, axis=0)
    delta[starts] = xy[starts]
    stream = np.empty(1 + len(sizes) + delta.size, dtype=np.int32)
    header = np.zeros(len(stream), dtype=bool)
    header[0] = True
    header[1 + 2 * starts + np.arange(len(sizes))] = True
    stream[header] = np.r_[len(sizes) + 1, sizes]
    stream[~header] = ((delta << 1) ^ (delta >> 31)).ravel()
    return varints(stream)


def publish(path, data):
    """Avoid invalidating unchanged tiles or serving partially written gzip."""
    if path.exists() and path.read_bytes() == data:
        return
    temp = path.with_suffix(".tmp")
    temp.write_bytes(data)
    temp.replace(path)


def main():
    began = time.monotonic()
    with zipfile.ZipFile(archive()) as z:
        entry = next(f for f in z.infolist() if f.filename.endswith("/land_polygons.shp"))
        retrieved = "%04d-%02d-%02d" % entry.date_time[:3]
        print(f"Reading OSM {retrieved}", flush=True)
        cells = group_rings(z.read(entry))
    print(f"Partitioned into {len(cells)} nonempty subcells in {time.monotonic() - began:.1f}s",
          flush=True)
    OUT.mkdir(parents=True, exist_ok=True)

    def write_group(key):
        col, row = key % COLS, key // COLS
        parts = [encode_cell(cells.get((col * WIDTH + i, row * WIDTH + j)))
                 for j in range(WIDTH) for i in range(WIDTH)]
        if all(p == SEA for p in parts):
            return "0", 0
        if all(p == LAND for p in parts):
            return "1", 0
        blob = gzip.compress(b"WLD1" + b"".join(parts), compresslevel=6, mtime=0)
        publish(OUT / f"c{col}_{row}.bin", blob)
        return "2", len(blob)

    with ThreadPoolExecutor(max_workers=6) as workers:
        results = list(workers.map(write_group, range(COLS * ROWS)))
    kinds = "".join(k for k, _ in results)
    index = {
        "source": "© OpenStreetMap contributors, full WGS84 land polygons from " + SOURCE,
        "license": "ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/)",
        "retrieved": retrieved, "level": LEVEL, "sublevel": SUBLEVEL,
        "cols": COLS, "rows": ROWS, "deg": DEG * WIDTH, "margin": MARGIN,
        "scale": SCALE, "kinds": kinds,
    }
    publish(OUT / "cells.json", json.dumps(index, ensure_ascii=False).encode("utf-8"))
    for key, kind in enumerate(kinds):
        if kind != "2":
            (OUT / f"c{key % COLS}_{key // COLS}.bin").unlink(missing_ok=True)
    sizes = [n for _, n in results if n]
    print(f"{len(sizes)} files, {sum(sizes) / 2**20:.1f} MiB, largest {max(sizes) / 2**20:.2f} MiB, "
          f"{time.monotonic() - began:.1f}s")


if __name__ == "__main__":
    main()
