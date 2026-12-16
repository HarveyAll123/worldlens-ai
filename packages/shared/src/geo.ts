/** Small, dependency-free geographic helpers used on both client and server. */

export type LonLat = [number, number];
export interface BBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

const EARTH_RADIUS_KM = 6371.0088;
const toRad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** True if the point is inside the bbox. Handles bboxes that cross the antimeridian. */
export function bboxContains(b: BBox, lat: number, lon: number): boolean {
  if (lat < b.south || lat > b.north) return false;
  if (b.west <= b.east) return lon >= b.west && lon <= b.east;
  return lon >= b.west || lon <= b.east;
}

export function parseBBox(value: string | null | undefined): BBox | null {
  if (!value) return null;
  const parts = value.split(',').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [west, south, east, north] = parts as [number, number, number, number];
  if (south < -90 || north > 90 || south > north) return null;
  if (west < -180 || west > 180 || east < -180 || east > 180) return null;
  return { west, south, east, north };
}

/** Perpendicular distance from p to segment ab in degree space (fine for simplification). */
function segDistSq(p: LonLat, a: LonLat, b: LonLat): number {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

/** Iterative Douglas–Peucker. `tolerance` is in degrees. Keeps endpoints. */
export function simplifyLine(points: LonLat[], tolerance: number): LonLat[] {
  if (points.length <= 2 || tolerance <= 0) return points.slice();
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    let maxSq = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const d = segDistSq(points[i]!, points[first]!, points[last]!);
      if (d > maxSq) {
        maxSq = d;
        index = i;
      }
    }
    if (index !== -1 && maxSq > sqTol) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  const out: LonLat[] = [];
  for (let i = 0; i < points.length; i++) if (keep[i]) out.push(points[i]!);
  return out;
}

/** Simplify a closed ring; returns null if it collapses below a valid ring. */
export function simplifyRing(ring: LonLat[], tolerance: number): LonLat[] | null {
  const s = simplifyLine(ring, tolerance);
  if (s.length < 4) return null;
  const first = s[0]!;
  const last = s[s.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) s.push([first[0], first[1]]);
  return s;
}

/** A polygon as GeoJSON has it: its outline, then its holes. */
export type Poly = LonLat[][];
export type PolyGeometry =
  { type: 'Polygon'; coordinates: Poly } | { type: 'MultiPolygon'; coordinates: Poly[] };

/** Simplify a (Multi)Polygon, dropping parts that vanish. Returns null if nothing remains. */
export function simplifyPolygonGeometry(g: PolyGeometry, tolerance: number): PolyGeometry | null {
  const simplifyPoly = (poly: Poly): Poly | null => {
    const outer = poly[0] ? simplifyRing(poly[0], tolerance) : null;
    if (!outer) return null;
    const holes = poly
      .slice(1)
      .map((r) => simplifyRing(r, tolerance))
      .filter((r): r is LonLat[] => !!r);
    return [outer, ...holes];
  };
  if (g.type === 'Polygon') {
    const p = simplifyPoly(g.coordinates);
    return p ? { type: 'Polygon', coordinates: p } : null;
  }
  const parts = g.coordinates.map(simplifyPoly).filter((p): p is Poly => !!p);
  return parts.length ? { type: 'MultiPolygon', coordinates: parts } : null;
}

export function geometryBBox(g: PolyGeometry): BBox {
  let west = 180;
  let south = 90;
  let east = -180;
  let north = -90;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys)
    for (const ring of poly)
      for (const [lon, lat] of ring) {
        if (lon < west) west = lon;
        if (lon > east) east = lon;
        if (lat < south) south = lat;
        if (lat > north) north = lat;
      }
  return { west, south, east, north };
}

export function countVertices(g: PolyGeometry): number {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let n = 0;
  for (const poly of polys) for (const ring of poly) n += ring.length;
  return n;
}

/** Round coordinates to `digits` decimals to shrink payloads. */
export function roundGeometry<T extends PolyGeometry>(g: T, digits = 3): T {
  const f = 10 ** digits;
  const r = (v: number) => Math.round(v * f) / f;
  const mapPoly = (poly: Poly): Poly =>
    poly.map((ring) => ring.map(([x, y]) => [r(x), r(y)] as LonLat));
  if (g.type === 'Polygon') return { ...g, coordinates: mapPoly(g.coordinates) };
  return { ...g, coordinates: (g.coordinates as Poly[]).map(mapPoly) } as T;
}

/** Suggested camera altitude (m) to frame a bbox. */
export function altitudeForBBox(b: BBox): number {
  const spanLat = b.north - b.south;
  const spanLon = b.west <= b.east ? b.east - b.west : 360 - (b.west - b.east);
  const span = Math.max(spanLat, spanLon * 0.6);
  return Math.min(20_000_000, Math.max(30_000, span * 111_000 * 1.8));
}

export function bboxCenter(b: BBox): { lat: number; lon: number } {
  const lat = (b.south + b.north) / 2;
  let lon = b.west <= b.east ? (b.west + b.east) / 2 : (b.west + b.east + 360) / 2;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}

/* -------------------------------------------------------------- label points */

const DEG = Math.PI / 180;
const KM_PER_DEG_LAT = (EARTH_RADIUS_KM * Math.PI) / 180;

/** Longitude in [-180, 180). */
export function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** `lon` moved by whole turns of the globe to lie within 180° of `ref`. */
const nearLon = (lon: number, ref: number) => lon + 360 * Math.round((ref - lon) / 360);

/**
 * The ring with continuous longitudes: no step of more than 180° between neighbours, so a ring
 * across the antimeridian (Chukotka, Fiji) runs past ±180 instead of jumping across the map.
 */
export function unwrapLonLatRing(ring: LonLat[]): LonLat[] {
  const out: LonLat[] = [];
  let shift = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i]!;
    if (i > 0) {
      const step = x - ring[i - 1]![0];
      if (step > 180) shift -= 360;
      else if (step < -180) shift += 360;
    }
    out.push([x + shift, y]);
  }
  return out;
}

/** Area of a ring on the globe (km²), whichever way round it runs. */
export function ringAreaKm2(ring: LonLat[]): number {
  // Shoelace on the cylindrical equal-area projection (x = longitude, y = sin latitude).
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    let dx = ring[i]![0] - ring[j]![0];
    if (dx > 180) dx -= 360;
    else if (dx < -180) dx += 360;
    sum += dx * DEG * (Math.sin(ring[i]![1] * DEG) + Math.sin(ring[j]![1] * DEG));
  }
  return (Math.abs(sum) / 2) * EARTH_RADIUS_KM ** 2;
}

/**
 * A polygon with continuous longitudes (unwrapLonLatRing) and its holes on the same turn of the
 * globe as its outline.
 */
export function unwrapPolygon(poly: Poly): Poly {
  const outline = unwrapLonLatRing(poly[0] ?? []);
  const ref = outline[0]?.[0] ?? 0;
  return [
    outline,
    ...poly.slice(1).map((hole) => {
      const h = unwrapLonLatRing(hole);
      const shift = h[0] ? nearLon(h[0][0], ref) - h[0][0] : 0;
      return shift ? h.map(([x, y]) => [x + shift, y] as LonLat) : h;
    }),
  ];
}

/** Area of a polygon: its outline less its holes (km²). */
export function polygonAreaKm2(poly: Poly): number {
  const [outline = [], ...holes] = unwrapPolygon(poly);
  return Math.max(0, ringAreaKm2(outline) - holes.reduce((a, h) => a + ringAreaKm2(h), 0));
}

/** Even–odd crossing test against every ring (outline and holes). */
function insideRings(x: number, y: number, rings: LonLat[][]): boolean {
  let inside = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  return inside;
}

/** Whether a point lies inside a polygon (in its outline, not in a hole), across ±180 too. */
export function insidePolygon(lon: number, lat: number, poly: Poly): boolean {
  const rings = unwrapPolygon(poly);
  const outline = rings[0]!;
  if (outline.length < 4) return false;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const [x] of outline) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }
  return insideRings(nearLon(lon, (minX + maxX) / 2), lat, rings);
}

interface Cell {
  x: number;
  y: number;
  /** Half the cell's size. */
  h: number;
  /** Distance from the cell's centre to the edge: positive inside. */
  d: number;
  /** The farthest any point in the cell can be from the edge. */
  max: number;
}

/** Cells by their `max`, largest first (a binary heap). */
class CellQueue {
  private heap: Cell[] = [];
  get size(): number {
    return this.heap.length;
  }
  push(c: Cell): void {
    const h = this.heap;
    h.push(c);
    for (let i = h.length - 1; i > 0;) {
      const parent = (i - 1) >> 1;
      if (h[parent]!.max >= h[i]!.max) break;
      [h[parent], h[i]] = [h[i]!, h[parent]!];
      i = parent;
    }
  }
  pop(): Cell {
    const h = this.heap;
    const top = h[0]!;
    const last = h.pop()!;
    if (h.length) {
      h[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && h[l]!.max > h[m]!.max) m = l;
        if (r < h.length && h[r]!.max > h[m]!.max) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i]!, h[m]!];
        i = m;
      }
    }
    return top;
  }
}

/**
 * The point of a polygon farthest from its edges — its "pole of inaccessibility" (Mapbox's
 * polylabel: a grid of cells refined where a better point can still be). Always inside the
 * shape and well away from its coast or borders, unlike a centroid or the mean of its
 * vertices, which land outside a C-shaped country or in the sea between its islands. Distances
 * are measured on a sinusoidal projection about the polygon's middle meridian, true east–west
 * as well as north–south at any latitude; a polygon across ±180 is unwrapped first.
 * `precisionKm`: how close to the very farthest point is good enough. `depth`, if given, is a
 * second distance (km, negative where not allowed — at sea, say) that the point must also be
 * far by: the result is the point farthest from both the edges and whatever `depth` measures.
 * It should change by at most a kilometre per kilometre moved, as a distance does.
 */
export function poleOfInaccessibility(
  poly: Poly,
  precisionKm = 1,
  depth?: (lon: number, lat: number) => number,
): LonLat {
  const rings = unwrapPolygon(poly);
  const outline = rings[0]!;
  if (!outline.length) return [0, 0];
  let lon0 = Infinity;
  let lon1 = -Infinity;
  for (const [x] of outline) {
    lon0 = Math.min(lon0, x);
    lon1 = Math.max(lon1, x);
  }
  const mid = (lon0 + lon1) / 2;
  // Kilometres east and north on the projection.
  const plane = rings.map((r) =>
    r.map(
      ([x, y]) => [(x - mid) * Math.cos(y * DEG) * KM_PER_DEG_LAT, y * KM_PER_DEG_LAT] as LonLat,
    ),
  );
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of plane[0]!) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const back = (x: number, y: number): LonLat => {
    const lat = y / KM_PER_DEG_LAT;
    return [wrapLon(mid + x / KM_PER_DEG_LAT / Math.max(1e-9, Math.cos(lat * DEG))), lat];
  };
  const size = Math.min(maxX - minX, maxY - minY);
  if (!(size > 0)) return back(plane[0]![0]![0], plane[0]![0]![1]);
  // Absolute precision for a country, finer for an island smaller than that.
  const precision = Math.min(precisionKm, size / 100);
  const cell = (x: number, y: number, h: number): Cell => {
    const p: LonLat = [x, y];
    let min = Infinity;
    for (const ring of plane)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
        min = Math.min(min, segDistSq(p, ring[i]!, ring[j]!));
    let d = (insideRings(x, y, plane) ? 1 : -1) * Math.sqrt(min);
    if (depth) d = Math.min(d, depth(...back(x, y)));
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };
  // A first guess: the outline's centroid (a good one for a compact shape), or the bbox centre.
  let a = 0;
  let cx = 0;
  let cy = 0;
  const o = plane[0]!;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const f = o[j]![0] * o[i]![1] - o[i]![0] * o[j]![1];
    cx += (o[j]![0] + o[i]![0]) * f;
    cy += (o[j]![1] + o[i]![1]) * f;
    a += f * 3;
  }
  let best = a ? cell(cx / a, cy / a, 0) : cell(o[0]![0], o[0]![1], 0);
  const centre = cell((minX + maxX) / 2, (minY + maxY) / 2, 0);
  if (centre.d > best.d) best = centre;
  const queue = new CellQueue();
  const h0 = size / 2;
  for (let x = minX; x < maxX; x += size)
    for (let y = minY; y < maxY; y += size) queue.push(cell(x + h0, y + h0, h0));
  for (let guard = 0; queue.size && guard < 100_000; guard++) {
    const c = queue.pop();
    if (c.d > best.d) best = c;
    if (c.max - best.d <= precision) continue;
    const h = c.h / 2;
    queue.push(cell(c.x - h, c.y - h, h));
    queue.push(cell(c.x + h, c.y - h, h));
    queue.push(cell(c.x - h, c.y + h, h));
    queue.push(cell(c.x + h, c.y + h, h));
  }
  return back(best.x, best.y);
}

/** The largest of a multipolygon's polygons (by area on the globe). */
export function largestPolygon(polys: Poly[]): Poly | null {
  let best: Poly | null = null;
  let area = -1;
  for (const p of polys) {
    if ((p[0]?.length ?? 0) < 4) continue;
    const a = polygonAreaKm2(p);
    if (a > area) [best, area] = [p, a];
  }
  return best;
}

/**
 * Where a country's name goes: the pole of inaccessibility of its largest part — on its land,
 * whatever its shape, and on the bulk of it rather than in the sea between it and its islands.
 */
export function labelPoint(polys: Poly[], precisionKm = 1): LonLat | null {
  const main = largestPolygon(polys);
  return main ? poleOfInaccessibility(main, precisionKm) : null;
}
