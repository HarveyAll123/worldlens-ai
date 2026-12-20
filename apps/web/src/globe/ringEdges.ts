type Bands = { rows: Map<number, number[]>; band: (latitude: number) => number };
const cache = new WeakMap<object, Bands>();

// A narrow enclave can lie entirely between successive samples of the
// stroke. Index the original ring edges by latitude for exact intersections.
export function indexEdges(source: object, getRings: () => number[][], scale = 4): Bands {
  const found = cache.get(source);
  if (found) return found;
  const rows = new Map<number, number[]>();
  const band = (latitude: number) => Math.floor(latitude * scale);
  const bands = { rows, band };
  for (const r of getRings()) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const x = r[j]!,
        y = r[j + 1]!,
        u = r[i]!,
        v = r[i + 1]!;
      if (x === u && y === v) continue;
      for (let k = band(Math.min(y, v)); k <= band(Math.max(y, v)); k++) {
        let row = rows.get(k);
        if (!row) rows.set(k, (row = []));
        row.push(x, y, u, v);
      }
    }
  }
  cache.set(source, bands);
  return bands;
}

export function contains({ rows, band }: Bands, x: number, y: number): boolean {
  const row = rows.get(band(y));
  if (!row) return false;
  let inside = false;
  for (let i = 0; i < row.length; i += 4) {
    const a = row[i]!,
      b = row[i + 1]!,
      c = row[i + 2]!,
      d = row[i + 3]!;
    if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) inside = !inside;
  }
  return inside;
}

export function cutsOn(
  cuts: number[],
  { rows, band }: Bands,
  x: number,
  y: number,
  dx: number,
  dy: number,
) {
  const bottom = band(Math.min(y, y + dy)),
    top = band(Math.max(y, y + dy));
  for (let k = bottom; k <= top; k++) {
    const row = rows.get(k);
    if (!row) continue;
    for (let i = 0; i < row.length; i += 4) {
      const a = row[i]!,
        b = row[i + 1]!,
        u = row[i + 2]! - a,
        v = row[i + 3]! - b;
      const det = dx * v - dy * u;
      if (!det) continue;
      const t = ((a - x) * v - (b - y) * u) / det;
      if (t <= 0 || t >= 1) continue;
      const h = ((a - x) * dy - (b - y) * dx) / det;
      if (h >= 0 && h <= 1) cuts.push(t);
    }
  }
}
