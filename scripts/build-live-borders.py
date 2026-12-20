"""Build LIVE close-up land lines and shared fill geometry from Terrae 2026.10 GeoPackages.

Python 3.11+, numpy and shapely >=2. Run from the repository root with
the directory containing both source files as the first argument.
Data © OpenStreetMap contributors and Terrae, distributed under ODbL.
"""
import hashlib
import json
import sqlite3
import sys
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import shapely as geo

SRC = 'https://huggingface.co/buckets/geodataset/terrae/resolve/full/adm0/2026.10/world/'
HASHES = {
    'de_facto': '64682b8e546146b83c59d8b6299c3abb79ae20b70f3bba1e2395ab8b2aea5bab',
    'disputes': '9315b4f3061ab5a7423f5df3335805c6faca5c5ddb2adc79a361af18785cf378',
}
OUT = Path('apps/web/public/data/live-borders')
SCALE = 1000000


def database(view):
    name = f'terrae-adm0-2026.10-high-{view}-lines.gpkg'
    path = Path(sys.argv[1]).resolve() / name
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        with urlopen(SRC + name) as source, path.open('xb') as dest:
            while buf := source.read(1 << 20):
                dest.write(buf)
    with path.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != HASHES[view]:
            raise ValueError('Unexpected input: ' + name)
    return sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)


def shape(blob):
    # GeoPackage header plus optional envelope, followed by ordinary WKB.
    assert blob[:2] == b'GP'
    return geo.from_wkb(blob[8 + (0, 32, 48, 48, 64)[(blob[3] >> 1) & 7]:])


def shoreline(parts):
    # A meridian ray from the South Pole never needs an artificial seam
    # across the date line. Exclude the implicit jumps between line strings.
    xy, ids = geo.get_coordinates(geo.get_parts(parts), return_index=True)
    take = (ids[1:] == ids[:-1]) & (np.abs(np.diff(xy[:, 0])) < 180)
    return xy[:-1][take].T, xy[1:][take].T


def left_side(coords, edges):
    # Count the boundaries below a point just to the left of a long edge.
    # Checking the right point too rejects coincident or degenerate lines.
    (x, y), (u, v) = edges

    def inside(p):
        a, b = p
        i = np.flatnonzero((x > a) != (u > a))
        crossings = y[i] + (a - x[i]) * (v[i] - y[i]) / (u[i] - x[i])
        return bool(np.count_nonzero(crossings < b) % 2)

    delta = np.diff(coords, axis=0)
    for i in np.argsort(np.sum(delta**2, axis=1))[::-1][:8]:
        dx, dy = delta[i]
        if not dx and not dy:
            continue
        p = (coords[i] + coords[i + 1]) / 2
        normal = np.array([-dy, dx]) / np.hypot(dx, dy) * .000001
        left = inside(p + normal)
        if left != inside(p - normal):
            return left
    raise ValueError(f'Cannot orient border near {coords[0]}')


def segment_keys(coords):
    pts = np.rint(coords * SCALE).astype(np.int64)
    ids = (pts[:, 0] + 180 * SCALE) * (200 * SCALE) + pts[:, 1]
    return zip(np.minimum(ids[1:], ids[:-1]), np.maximum(ids[1:], ids[:-1]))


def write(name, data):
    (OUT / name).write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False), encoding='utf8')


def build_fills(db, tiles, names):
    # A land arc belongs to *both* countries. Its ID is its position in the
    # existing line tile, so the browser can substitute that exact line at
    # close zoom. Keep endpoints even where simplification would lose a loop.
    offsets, arcs, ways = {}, [], defaultdict(list)
    for key, runs in tiles.items():
        offsets[key] = len(arcs)
        for a, b, *_, deltas in runs:
            p = np.cumsum(np.array(deltas).reshape(-1, 2), axis=0)
            low = geo.simplify(geo.LineString(p), 0.008 * SCALE, preserve_topology=False)
            q = geo.get_coordinates(low)
            if len(q) < min(len(p), 4):
                q = p[np.linspace(0, len(p)-1, min(len(p), 4), dtype=int)]
            ways[a].append(len(arcs))
            ways[b].append(len(arcs))
            arcs.append(np.diff(q.astype('int64'), axis=0, prepend=[[0, 0]]).ravel().tolist())
    inland = len(arcs)
    islets = {}
    for a, name, blob in db.execute(
            "SELECT side_a,name_a,geom FROM de_facto_lines WHERE line_kind='coastline' ORDER BY fid"):
        names[a] = name
        parts = geo.get_parts(shape(blob))
        # Water is clipped again by the detailed OSM land mask in the browser.
        # Keep an open coast's exact joins with the land border on each end.
        closed = geo.is_closed(parts)
        simple = geo.simplify(parts, 0.018, preserve_topology=False)
        # A very short international border can share a small island with
        # a single open coastline. Keeping just the two ends of that coast
        # would collapse the ring to the same line as the border.
        collapsed = ~closed & (geo.get_num_coordinates(simple) < 3)
        simple[collapsed] = parts[collapsed]
        tiny = closed & (geo.get_num_coordinates(simple) < 4)
        # Even a small island nation needs at least one real ring.
        if np.all(tiny) and not ways[a]:
            biggest = np.argmax(geo.length(parts))
            simple[biggest] = geo.simplify(parts[biggest], 0.001, preserve_topology=True)
            tiny[biggest] = False
        for line in simple[~tiny]:
            coords = geo.get_coordinates(line)
            if len(coords) < 2:
                raise ValueError(f'Empty coastline in {a}')
            xy = np.rint(coords * SCALE).astype('int64')
            # Close Antarctica via the South Pole. Matching endpoints on
            # opposite sides of the date line are already joined elsewhere.
            if a == 'ATA' and abs(xy[0, 0] - xy[-1, 0]) == 360 * SCALE:
                xy = np.vstack([xy, [xy[-1, 0], -90*SCALE], [0, -90*SCALE],
                                [xy[0, 0], -90*SCALE], xy[0]])
            ways[a].append(len(arcs))
            arcs.append(np.diff(xy, axis=0, prepend=[[0, 0]]).ravel().tolist())

        # Small islands that collapse at world scale. Group neighbouring
        # 0.1° cells into runs for the coastal underpaint only. The OSM
        # shore cuts out water, and actual country rings always paint last.
        bounds = geo.bounds(parts[tiny])
        if len(bounds):
            cells = np.floor(bounds * 10).astype(int)
            rows = defaultdict(set)
            for x, y, X, Y in np.unique(cells, axis=0).tolist():
                for j in range(y, Y+1):
                    rows[j].update(range(x, X+1))
            runs = []
            for y, xs in sorted(rows.items()):
                x0 = prev = min(xs)
                for x in sorted(xs):
                    if x > prev+1:
                        runs.extend([x0, prev+1, y])
                        x0 = x
                    prev = x
                runs.extend([x0, prev+1, y])
            islets[a] = runs

    if names.keys() != ways.keys():
        raise ValueError("Missing country geometry")
    write('fills.json', dict(scale=SCALE, offsets=offsets, inland=inland, arcs=arcs,
                             names=names, ways=ways, islets=islets))
    print(len(ways), 'fill units,', inland, 'land arcs,', len(arcs)-inland, 'coasts')


def main():
    db = database('de_facto')
    overlay = database('disputes')
    contested = set()
    for blob, in overlay.execute("SELECT geom FROM disputes_lines WHERE line_kind='area_boundary'"):
        for line in shape(blob).geoms:
            contested.update(segment_keys(geo.get_coordinates(line)))
    boundaries = defaultdict(list)
    countries = {}
    for a, b, na, nb, blob in db.execute(
            "SELECT side_a,side_b,name_a,name_b,geom FROM de_facto_lines WHERE line_kind='land_boundary' ORDER BY fid"):
        lines = shape(blob)
        boundaries[a].append((b, lines))
        countries.update({a: na, b: nb})

    tiles = defaultdict(list)
    extents = {}
    total = disputed = 0
    for a, sides in boundaries.items():
        # Only coastlines needed to determine the orientation are read.
        # No coastline or maritime boundary is exported.
        pieces = [shape(r[0]) for r in db.execute(
            'SELECT geom FROM de_facto_lines WHERE side_a=? OR side_b=?', (a, a))]
        area = shoreline(pieces)
        for b, lines in sides:
            for line in lines.geoms:
                pts = geo.get_coordinates(line)
                if not left_side(pts, area):
                    pts = pts[::-1]
                flags = [int(k in contested or a.startswith(('SA-', 'DF-')) or b.startswith(('SA-', 'DF-')))
                         for k in segment_keys(pts)]
                total += len(flags)
                disputed += sum(flags)
                pts = np.rint(pts * SCALE).astype(np.int64)
                start = 0
                for end in range(1, len(pts)):
                    # Neighbouring runs share their original vertex, even at tile edges.
                    if (end < len(flags) and end-start < 220 and flags[end] == flags[start]
                            and max(abs(pts[end] - pts[start])) < SCALE // 2):
                        continue
                    chunk = pts[start:end+1]
                    if np.max(np.abs(np.diff(chunk[:, 0]))) > 180 * SCALE:
                        raise ValueError(f'Unsplit date line in {a} {b}')
                    w, s = chunk.min(axis=0).tolist()
                    e, n = chunk.max(axis=0).tolist()
                    key = f'{(w + 180*SCALE)//(10*SCALE)}_{(s + 90*SCALE)//(10*SCALE)}'
                    deltas = np.diff(chunk, axis=0, prepend=[[0, 0]])
                    tiles[key].append([a, b, flags[start], w, s, e, n, deltas.ravel().tolist()])
                    prev = extents.get(key, [w, s, e, n])
                    extents[key] = [min(prev[0], w), min(prev[1], s), max(prev[2], e), max(prev[3], n)]
                    start = end
        del pieces, area
    OUT.mkdir(exist_ok=True, parents=True)
    for key, chunks in tiles.items():
        write(key + '.json', chunks)
    write('index.json', dict(scale=SCALE, tiles=extents, countries=countries, source='Terrae 2026.10 ADM0 de facto land lines, high detail', url=SRC, attribution='© OpenStreetMap contributors, Terrae', license='https://opendatacommons.org/licenses/odbl/1-0/'))
    print(len(countries), 'sides,', len(tiles), 'tiles,', total, 'segments,', disputed, 'disputed')
    build_fills(db, tiles, dict(countries))


if __name__ == '__main__':
    main()
