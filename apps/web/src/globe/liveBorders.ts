import type { BorderLineLike } from './GeometryLayers';

type Box = [number, number, number, number];
export interface BorderIndex {
  scale: number;
  countries: Record<string, string>;
  tiles: Record<string, Box>;
}
export type BorderTile = Array<[string, string, 0 | 1, ...Box, number[]]>;
interface Part {
  left: string;
  right: string;
  points: number[][];
}
export interface LiveDetail {
  names: Set<string>;
  byIso: Record<string, string>;
  lines: BorderLineLike[];
  parts: Part[];
}

// Match Terrae administrative units to the names used by the OHM country cards.
// Never create an international line between two divisions of one country.
const aliases: Record<string, string> = {
  ALA: 'Finland',
  CHN: "People's Republic of China",
  HKG: "People's Republic of China",
  MAC: "People's Republic of China",
  COD: 'Democratic Republic of the Congo',
  CZE: 'Czech Republic',
  GMB: 'The Gambia',
  GUF: 'France',
  MAF: 'France',
  SPM: 'France',
  NLD: 'Kingdom of the Netherlands',
  SXM: 'Kingdom of the Netherlands',
  TLS: 'East Timor',
  TUR: 'Türkiye',
};

// Match against the actual extent of each tile. A line can cross a grid edge
// without a vertex there. The padding also covers rounded camera coordinates.
function inView(index: BorderIndex, bbox: string) {
  const [w, s, e, n] = bbox.split(',').map(Number) as Box;
  const k = index.scale;
  return (x: number, y: number, X: number, Y: number) =>
    Y >= (s - 0.25) * k &&
    y <= (n + 0.25) * k &&
    (w <= e
      ? X >= (w - 0.25) * k && x <= (e + 0.25) * k
      : X >= (w - 0.25) * k || x <= (e + 0.25) * k);
}

export function tilesForView(index: BorderIndex, bbox: string) {
  const intersects = inView(index, bbox);
  return Object.keys(index.tiles).filter((key) => intersects(...index.tiles[key]!));
}

export function countryName(id: string, names: Record<string, string>) {
  return aliases[id] ?? names[id]!;
}

const decoded = new WeakMap<number[], { scale: number; arc: number[] }>();

/** The same integer deltas drive both the line and the two adjoining fills. */
export function decodeArc(deltas: number[], scale: number) {
  const cached = decoded.get(deltas);
  if (cached?.scale === scale) return cached.arc;
  const out = new Array<number>(deltas.length);
  let x = 0,
    y = 0;
  for (let i = 0; i < deltas.length; i += 2) {
    x += deltas[i]!;
    y += deltas[i + 1]!;
    out[i] = x / scale;
    out[i + 1] = y / scale;
  }
  decoded.set(deltas, { scale, arc: out });
  return out;
}

export function liveDetail(index: BorderIndex, tiles: BorderTile[], bbox: string): LiveDetail {
  const name = (id: string) => countryName(id, index.countries);
  const names = new Set(Object.keys(index.countries).map(name));
  const parts: Part[] = [],
    lines: BorderLineLike[] = [];
  const intersects = inView(index, bbox);
  for (const tile of tiles)
    for (const [a, b, disputed, w, s, e, n, deltas] of tile) {
      if (!intersects(w, s, e, n)) continue;
      const left = name(a),
        right = name(b);
      if (left === right) continue;
      const points: number[][] = [];
      const arc = decodeArc(deltas, index.scale);
      for (let i = 0; i < arc.length; i += 2) points.push([arc[i]!, arc[i + 1]!]);
      parts.push({ left, right, points });
      lines.push({
        properties: { certainty: disputed ? 'DISPUTED' : 'CERTAIN' },
        geometry: { type: 'LineString', coordinates: points },
      });
    }
  return {
    names,
    parts,
    lines,
    byIso: Object.fromEntries(Object.keys(index.countries).map((k) => [k, name(k)])),
  };
}

/** Local correction to the global polygon lookup. Only cross to an adjacent
 * country near its land border. Preserve open water and disputed picks. */
export function countryNearBorder(
  detail: LiveDetail,
  lon: number,
  lat: number,
  current: string,
): string {
  const cos = Math.cos((lat * Math.PI) / 180);
  let nearest = (3 / 111) ** 2,
    name = current;
  for (const [j, { left, right, points }] of detail.parts.entries()) {
    if (left !== current && right !== current) continue;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!,
        b = points[i]!;
      const dx = (b[0]! - a[0]!) * cos,
        dy = b[1]! - a[1]!;
      const x = (lon - a[0]!) * cos,
        y = lat - a[1]!;
      const len = dx * dx + dy * dy;
      if (!len) continue;
      const t = Math.max(0, Math.min(1, (x * dx + y * dy) / len));
      const d = (x - t * dx) ** 2 + (y - t * dy) ** 2;
      if (d >= nearest) continue;
      nearest = d;
      name =
        detail.lines[j]!.properties.certainty === 'DISPUTED' || d === 0
          ? current
          : dx * y - dy * x > 0
            ? left
            : right;
    }
  }
  return name;
}
