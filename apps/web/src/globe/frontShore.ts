/** Intersect the front with the same OSM land and lake rings as the fill.
 * Each segment is at most 0.05° long. Split at tile edges before testing
 * rings, since adjacent coastal cells intentionally overlap. */
import type { ShoreSections } from '@worldlens/shared';
import type { WarZone } from './territory';
import type { LandRing, LandSource, TileLand } from './land';
import { contains, cutsOn, indexEdges } from './ringEdges';

const bands = (rings: LandRing[], scale: number) =>
  indexEdges(rings, () => rings.map((ring) => ring.flat), scale);

export function shoreSections(
  size: number,
  lookup: (col: number, row: number) => TileLand | undefined,
): ShoreSections {
  const cols = 360 / size;
  const scale = size < 1 ? 256 : 16;
  return ([x, y], [u, v]) => {
    const dx = u - x - 360 * Math.round((u - x) / 360),
      dy = v - y;
    const grid = [0, 1];
    const split = (value: number, step: number) => {
      if (!step) return;
      const edge = (Math.floor(Math.min(value, value + step) / size) + 1) * size;
      const t = (edge - value) / step;
      if (t > 1e-10 && t < 1 - 1e-10) grid.push(t);
    };
    split(x + 180, dx);
    split(y + 90, dy);
    grid.sort((a, b) => a - b);
    const result: [number, number][] = [];
    const keep = (lo: number, hi: number) => {
      const end = result.at(-1);
      if (end && Math.abs(end[1] - lo) < 1e-10) end[1] = hi;
      else result.push([lo, hi]);
    };
    for (let k = 1; k < grid.length; k++) {
      const lo = grid[k - 1]!,
        hi = grid[k]!;
      if (hi - lo < 1e-10) continue;
      const mid = (lo + hi) / 2;
      const col = Math.floor((x + 180 + mid * dx) / size);
      const row = Math.floor((y + 90 + mid * dy) / size);
      const ground = lookup((col + cols) % cols, row);
      if (!ground) return undefined;
      if (ground === 'sea') continue;
      if (ground === 'land') {
        keep(lo, hi);
        continue;
      }
      const lon = x - 360 * Math.floor(col / cols);
      const land = bands(ground.land, scale);
      const lakes = bands(ground.lakes, scale);
      const cuts = [hi];
      for (const mask of [land, lakes]) cutsOn(cuts, mask, lon, y, dx, dy);
      cuts.sort((a, b) => a - b);
      let start = lo;
      for (const end of cuts) {
        if (end > hi || end - start < 1e-10) continue;
        const t = (start + end) / 2;
        const a = lon + t * dx,
          b = y + t * dy;
        if (contains(land, a, b) && !contains(lakes, a, b)) keep(start, end);
        start = end;
      }
    }
    return result;
  };
}

/** Align requests with groups of tiles, so panning doesn't repeatedly
 * rebuild the coast index. Leave remote, off-screen fronts on the shared mask. */
export function shoreWindow(view: string | null, close: boolean, zones?: WarZone[]): string | null {
  if (!view) return null;
  const [w, s, e, n] = view.split(',').map(Number) as [number, number, number, number];
  if (![w, s, e, n].every(Number.isFinite)) return null;
  // A front on another continent shouldn't cause extra coastal requests
  // whenever the camera moves. Include the short path across the date line.
  const east = e < w ? e + 360 : e;
  if (
    zones &&
    !zones.some(
      ({ bbox: [x, y, u, v], maritime, a, b }) =>
        !maritime &&
        a.length &&
        b.length &&
        y <= n &&
        v >= s &&
        Math.ceil((w - u) / 360) * 360 <= east - x,
    )
  )
    return null;
  for (const level of close ? [8, 5] : [5]) {
    const size = 180 / 2 ** level;
    const left = Math.floor((w + 180) / size) - 1,
      right = Math.floor((e + 180 + (w > e ? 360 : 0)) / size) + 1;
    const bottom = Math.max(0, Math.floor((s + 90) / size) - 1);
    const top = Math.min(2 ** level - 1, Math.floor((n + 90) / size) + 1);
    if ((right - left + 1) * (top - bottom + 1) <= 160)
      return [level, left, bottom, right, top].join(',');
  }
  return null;
}

export async function loadShore(source: LandSource, windowKey: string): Promise<ShoreSections> {
  const [level, left, bottom, right, top] = windowKey.split(',').map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const size = 180 / 2 ** level,
    cols = 360 / size;
  const cells = new Map<number, TileLand>();
  const loads: Promise<void>[] = [];
  for (let j = bottom; j <= top; j++) {
    for (let i = left; i <= right; i++) {
      const col = (i + cols) % cols;
      const land = source.forTile(col * size - 180, j * size - 90, level);
      loads.push(
        Promise.resolve(land).then((value) => {
          cells.set(j * cols + col, value);
        }),
      );
    }
  }
  await Promise.all(loads);
  return shoreSections(size, (i, j) => cells.get(j * cols + i));
}
