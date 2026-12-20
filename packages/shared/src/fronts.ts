/**
 * Front lines that move with the date, reconstructed rather than drawn.
 *
 * No open dataset records where the fronts of past wars ran day by day. What is recorded, and
 * checkable, is when places changed hands (Minsk: taken 28 June 1941, retaken 3 July 1944). A
 * theatre here is a list of such places with the periods one side held them. For any moment
 * the front is the line between the places that side holds and those it does not:
 *
 *  - each place gets a level: positive while side A holds it, negative otherwise, growing with
 *    the time since (or until) it changed hands and capped at the theatre's horizon — so a
 *    line moves toward a place in the weeks before it falls, crosses it on the day, and comes
 *    to rest half-way to the next place still held;
 *  - the levels are interpolated over a triangulation of the places (Delaunay) and the zero
 *    contour is the front; an encircled place gets a ring around it;
 *  - triangles with a very long side are left out (no line across ground with no places),
 *    and what falls in the sea is clipped away.
 *
 * The result is a reconstruction (certainty RECONSTRUCTED). Control at listed places
 * follows the supplied dates, with interpolation between them. It is never survey-grade.
 */

import type { LonLat } from './geo';

export interface FrontPlace {
  name: string;
  lat: number;
  lon: number;
  /** Periods side A held the place: [from, to) in days since 1970-01-01 UTC. */
  held: Array<[number, number]>;
  /**
   * In a country that took no part (Switzerland beside the Western Front): no front and no
   * control is worked out across it.
   */
  neutral?: boolean;
}

/** Independently interpolated areas separated by open sea or unoccupied ground.
 * The bounds must be outside the land being modelled. */
export interface FrontSector {
  bounds: [west: number, south: number, east: number, north: number];
  horizonDays?: number;
}

export interface FrontTheatre {
  id: string;
  /** "Eastern Front". */
  name: string;
  /** "World War II". */
  war: string;
  conflictId: string;
  sideA: string;
  sideB: string;
  /** First and last calendar days, both inclusive (days since 1970-01-01 UTC). */
  start: number;
  end: number;
  /** Days around a place changing hands during which the line moves toward or past it. */
  horizonDays: number;
  /** Triangles with a longer side are skipped. */
  maxEdgeKm: number;
  /** Optional larger span across open water inside a concave coastline. */
  maxSeaEdgeKm?: number;
  /** False for island wars, whose line is a perimeter at sea. */
  clipToLand: boolean;
  places: FrontPlace[];
  sectors?: FrontSector[];
  /** Tactical groups, sampled only during the first position's A periods. */
  temporaryPositions?: string[][];
  /** How far a terminal position can extend over open ground. */
  inlandReachKm?: number;
  /** Isolated posts. Their local footprint cannot pull the front towards them. */
  localControlKm?: Record<string, number>;
  /**
   * For colouring the map by who held the ground: each side's colour (a key of the web app's
   * palette, e.g. "germany") and the countries of the time that were its own, as a
   * case-insensitive pattern on their names. Ground side A holds inside side B's countries
   * is shown in A's colour, and the reverse.
   */
  colorA: string;
  colorB: string;
  politiesA: string;
  politiesB: string;
  /** Where the dates can be checked. */
  sources: string[];
  note?: string;
}

/** True where a point is on land. */
export type LandTest = (lon: number, lat: number) => boolean;

const DAY_MS = 86_400_000;
/** Days since 1970-01-01 UTC (fractional: hours count). */
export const dayNumber = (ms: number) => ms / DAY_MS;
export const dayToMs = (day: number) => day * DAY_MS;

/** Whether the theatre has a front at this moment. */
export const theatreActive = (t: FrontTheatre, day: number) => day >= t.start && day < t.end + 1;

/** A point set along a line of known course (its name starts with "~"): never listed. */
export const unnamed = (place: FrontPlace) => place.name.startsWith('~');

/** Whether side A holds a place at this moment. */
export function heldByA(place: FrontPlace, day: number): boolean {
  return place.held.some(([from, to]) => day >= from && day < to);
}

const MIN_LEVEL = 0.02;

/**
 * A place's level in [-1, 1]: positive while side A holds it. Its size is the time since or
 * until the nearest change of hands, as a share of the horizon.
 */
export function placeLevel(place: FrontPlace, day: number, horizonDays: number): number {
  let inside = Infinity;
  let outside = Infinity;
  for (const [from, to] of place.held) {
    if (day >= from && day < to) inside = Math.min(inside, day - from, to - day);
    else outside = Math.min(outside, day < from ? from - day : day - to);
  }
  if (inside !== Infinity) return Math.max(MIN_LEVEL, Math.min(1, inside / horizonDays));
  return -Math.max(MIN_LEVEL, Math.min(1, outside / horizonDays));
}

/* ------------------------------------------------------------------ triangulation */

type Triangle = [number, number, number];

interface Mesh {
  /** Longitudes unwrapped around the theatre's middle (so a theatre may span 180°). */
  lon: number[];
  lat: number[];
  /**
   * The place each point takes its level from: itself, or — for the points added off the
   * coast (see `meshOf`) — the coastal place they stand out from.
   */
  src: number[];
  /** Ground triangles (indices of points) with no side longer than the theatre allows. */
  triangles: Triangle[];
  /** The subset supported by actual places or an extension out to the coast. */
  lineTriangles: Triangle[];
  /** A triangle containing one of these twins may carry a line only inside the real hull. */
  groundOnly: Set<number>;
  hull: LonLat[];
  limits?: number[][];
}

const meshes = new WeakMap<FrontTheatre, { plain?: Mesh; land?: LandTest; coastal?: Mesh }>();

/** Delaunay triangulation (Bowyer–Watson) of points in a plane. */
export function delaunay(x: number[], y: number[]): Triangle[] {
  return triangulate(x, y).triangles;
}

/**
 * Build the fill once. A triangle would be removed by inserting a neutral
 * point precisely when its circumcircle contains that point. Test this on
 * the very same triangles: retriangulating after renumbering the points
 * can flip the diagonal of a rectangle far away from neutral ground.
 */
function triangulate(x: number[], y: number[], neutral?: (i: number) => boolean) {
  const triangles: Triangle[] = [];
  const blocked = new Set<Triangle>();
  const points: number[] = [];
  const excluded: number[] = [];
  for (let i = 0; i < x.length; i++) (neutral?.(i) ? excluded : points).push(i);
  const n = points.length;
  if (n < 3) return { triangles, blocked };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const i of points) {
    minX = Math.min(minX, x[i]!);
    maxX = Math.max(maxX, x[i]!);
    minY = Math.min(minY, y[i]!);
    maxY = Math.max(maxY, y[i]!);
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  // A deterministic nudge (a millionth of the span) keeps collinear and repeated points apart.
  const px = points.map((p, i) => x[p]! + span * 1e-6 * Math.sin(i * 12.9898));
  const py = points.map((p, i) => y[p]! + span * 1e-6 * Math.cos(i * 78.233));
  px.push(midX - 30 * span, midX, midX + 30 * span);
  py.push(midY - span, midY + 30 * span, midY - span);

  interface Tri {
    a: number;
    b: number;
    c: number;
    cx: number;
    cy: number;
    r2: number;
  }
  const make = (a: number, b: number, c: number): Tri => {
    const ax = px[a]!;
    const ay = py[a]!;
    const bx = px[b]! - ax;
    const by = py[b]! - ay;
    const cx = px[c]! - ax;
    const cy = py[c]! - ay;
    const d = 2 * (bx * cy - by * cx);
    if (Math.abs(d) < 1e-18) return { a, b, c, cx: ax, cy: ay, r2: Infinity };
    const b2 = bx * bx + by * by;
    const c2 = cx * cx + cy * cy;
    const ux = (cy * b2 - by * c2) / d;
    const uy = (bx * c2 - cx * b2) / d;
    return { a, b, c, cx: ax + ux, cy: ay + uy, r2: ux * ux + uy * uy };
  };

  let tris: Tri[] = [make(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const edges = new Map<string, [number, number]>();
    const keep: Tri[] = [];
    for (const t of tris) {
      const dx = px[i]! - t.cx;
      const dy = py[i]! - t.cy;
      if (dx * dx + dy * dy < t.r2) {
        for (const [u, v] of [
          [t.a, t.b],
          [t.b, t.c],
          [t.c, t.a],
        ] as Array<[number, number]>) {
          const key = u < v ? `${u}_${v}` : `${v}_${u}`;
          // An edge shared by two removed triangles is inside the hole: not on its rim.
          if (edges.has(key)) edges.delete(key);
          else edges.set(key, [u, v]);
        }
      } else keep.push(t);
    }
    for (const [u, v] of edges.values()) keep.push(make(u, v, i));
    tris = keep;
  }
  for (const t of tris) {
    if (t.a >= n || t.b >= n || t.c >= n) continue;
    const face: Triangle = [points[t.a]!, points[t.b]!, points[t.c]!];
    triangles.push(face);
    for (const i of excluded) {
      const dx = x[i]! - t.cx;
      const dy = y[i]! - t.cy;
      if (dx * dx + dy * dy < t.r2) {
        blocked.add(face);
        break;
      }
    }
  }
  return { triangles, blocked };
}

const KM_PER_DEG = 111.2;
/** How far off the coast, or beyond the outermost places, the mesh is carried (see `meshOf`). */
const OFFSHORE_KM = 110;
/** Where that would be on land, the ground is carried only this far (and the line not at all). */
const ONSHORE_KM = 40;
/** Along a long outer edge the mesh is carried outward at points this far apart. */
const SKIRT_STEP_KM = 90;

interface Partition {
  sectors: Array<{ theatre: FrontTheatre; indices: number[] }>;
  posts: Array<{ place: FrontPlace; area: LonLat[] }>;
}

const partitions = new WeakMap<FrontTheatre, Map<string, Partition>>();

/** Keep the original place indices for dates and search. The meshes and
 * post footprints are stable even when the holder changes. */
function partition(t: FrontTheatre, day: number): Partition | undefined {
  if (!t.localControlKm && !t.sectors && !t.temporaryPositions) return;
  // A brief ambush is evidence for one day. It cannot be treated as a
  // permanent enemy position for the rest of a multi-year campaign.
  const inactive = t.temporaryPositions?.filter((group) => {
    const p = t.places.find((p) => p.name === group[0]);
    return !p || !heldByA(p, day);
  });
  const key = inactive?.map((group) => group[0]).join('|') ?? '';
  const cache = partitions.get(t) ?? new Map<string, Partition>();
  const hit = cache.get(key);
  if (hit) return hit;
  const skip = new Set(inactive?.flat());
  const posts: Partition['posts'] = [];
  const groups = t.sectors ?? [undefined];
  const sectors = groups.map((sector) => {
    const indices: number[] = [];
    const places: FrontPlace[] = [];
    for (const [i, p] of t.places.entries()) {
      if (t.localControlKm?.[p.name] || skip.has(p.name)) continue;
      if (sector) {
        const [w, s, e, n] = sector.bounds;
        if (p.lon < w || p.lon > e || p.lat < s || p.lat > n) continue;
      }
      indices.push(i);
      places.push(p);
    }
    return {
      indices,
      theatre: {
        ...t,
        places,
        localControlKm: undefined,
        sectors: undefined,
        temporaryPositions: undefined,
        bounds: sector?.bounds,
        horizonDays: sector?.horizonDays ?? t.horizonDays,
      },
    };
  });
  for (const place of t.places) {
    const km = t.localControlKm?.[place.name];
    if (!km) continue;
    const r = km / KM_PER_DEG;
    const x = r / Math.cos((place.lat * Math.PI) / 180);
    const area = Array.from({ length: 32 }, (_, i): LonLat => {
      const angle = (i * Math.PI) / 16;
      return [place.lon + x * Math.cos(angle), place.lat + r * Math.sin(angle)];
    });
    posts.push({ place, area });
  }
  const result = { sectors, posts };
  cache.set(key, result);
  partitions.set(t, cache);
  return result;
}

/** Indices of the points on the convex hull, counter-clockwise (Andrew's monotone chain). */
function convexHull(x: number[], y: number[], use: number[]): number[] {
  const pts = [...use].sort((a, b) => x[a]! - x[b]! || y[a]! - y[b]!);
  if (pts.length < 3) return pts;
  const cross = (o: number, a: number, b: number) =>
    (x[a]! - x[o]!) * (y[b]! - y[o]!) - (y[a]! - y[o]!) * (x[b]! - x[o]!);
  const half = (list: number[]) => {
    const out: number[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0)
        out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half(pts.reverse())];
}

/**
 * The theatre's triangulation. Places on the edge of it that face the sea get a twin a little
 * way offshore, holding whatever they hold: without it the ground beyond the last town — a
 * cape, a coast between two ports — would belong to no triangle, and a front would stop short
 * of the shore. (What lies in the sea is clipped or never painted.)
 *
 * For the ground each side holds the mesh is carried outward all the way round, on
 * land too, and along its long outer edges: every stretch of country within reach of the
 * outermost places is then on one side or the other, as the nearest of them is — a peninsula
 * beyond the last town listed is not left out. The line itself is not drawn out there.
 */
function meshOf(theatre: FrontTheatre & { bounds?: FrontSector['bounds'] }, land?: LandTest): Mesh {
  const entry = meshes.get(theatre);
  const cached = !land ? entry?.plain : entry?.land === land ? entry.coastal : undefined;
  if (cached) return cached;
  const places = theatre.places;
  // The middle longitude, on a circle (a theatre can straddle the antimeridian).
  let sx = 0;
  let sy = 0;
  let lat0 = 0;
  for (const p of places) {
    sx += Math.cos((p.lon * Math.PI) / 180);
    sy += Math.sin((p.lon * Math.PI) / 180);
    lat0 += p.lat / places.length;
  }
  const lon0 = (Math.atan2(sy, sx) * 180) / Math.PI;
  const src = places.map((_, i) => i);
  const lon = src.map((i) => lon0 + ((((places[i]!.lon - lon0) % 360) + 540) % 360) - 180);
  const lat = src.map((i) => places[i]!.lat);
  const k = Math.cos((lat0 * Math.PI) / 180);
  const x = lon.map((v) => (v - lon0) * k * KM_PER_DEG);
  const y = lat.map((v) => (v - lat0) * KM_PER_DEG);
  const neutral = (i: number) => places[src[i]!]!.neutral === true;
  const real = x.length;
  const groundOnly = new Set<number>();
  let core: LonLat[] = [];
  if (land) {
    const hull = convexHull(
      x,
      y,
      x.map((_, i) => i).filter((i) => !neutral(i)),
    );
    core = hull.map((i) => [lon[i]!, lat[i]!]);
    // A twin of mesh point `from`, out from (bx, by) along the unit vector (ux, uy).
    const twin = (bx: number, by: number, ux: number, uy: number, from: number) => {
      const at = (km: number) => {
        const gx = bx + ux * km;
        const gy = by + uy * km;
        return { gx, gy, glon: lon0 + gx / (k * KM_PER_DEG), glat: lat0 + gy / KM_PER_DEG };
      };
      let g = at(OFFSHORE_KM);
      if (land(wrapLon(g.glon), g.glat)) {
        // Land out there: the line is not carried over it at all, and the ground only a
        // little way — beyond the last place known, nothing says how far a side reached.
        // An intermediate point on a long hull edge can itself be far
        // from the nearest place. Respect a narrow inland limit there too.
        if (
          theatre.inlandReachKm !== undefined &&
          Math.hypot(x[from]! - bx, y[from]! - by) > theatre.inlandReachKm + 1
        )
          return;
        groundOnly.add(x.length);
        g = at(theatre.inlandReachKm ?? ONSHORE_KM);
      }
      if (!theatre.clipToLand) groundOnly.add(x.length);
      // A support point beyond an island may otherwise land on the
      // opposite shore. The convex hull stays inside the sea boundaries.
      if (theatre.bounds) {
        const [w, s, e, n] = theatre.bounds;
        g.glon = Math.max(w, Math.min(e, g.glon));
        g.glat = Math.max(s, Math.min(n, g.glat));
        g.gx = (g.glon - lon0) * k * KM_PER_DEG;
        g.gy = (g.glat - lat0) * KM_PER_DEG;
      }
      lon.push(g.glon);
      lat.push(g.glat);
      x.push(g.gx);
      y.push(g.gy);
      src.push(src[from]!);
    };
    const unit = (dx: number, dy: number) => {
      const len = Math.hypot(dx, dy) || 1;
      return [dy / len, -dx / len] as const;
    };
    for (let h = 0; h < hull.length && hull.length >= 3; h++) {
      const prev = hull[(h + hull.length - 1) % hull.length]!;
      const at = hull[h]!;
      const next = hull[(h + 1) % hull.length]!;
      // Outward: the sum of the two edges' outward normals (the hull runs counter-clockwise).
      const n1 = unit(x[at]! - x[prev]!, y[at]! - y[prev]!);
      const n2 = unit(x[next]! - x[at]!, y[next]! - y[at]!);
      const len = Math.hypot(n1[0] + n2[0], n1[1] + n2[1]) || 1;
      twin(x[at]!, y[at]!, (n1[0] + n2[0]) / len, (n1[1] + n2[1]) / len, at);
      // Along the edge to the next: each point outward of it takes after the place nearest
      // to it — often one inside the edge, not either of its ends.
      const dx = x[next]! - x[at]!;
      const dy = y[next]! - y[at]!;
      const steps = Math.floor(Math.hypot(dx, dy) / SKIRT_STEP_KM);
      for (let j = 1; j <= steps; j++) {
        const t = j / (steps + 1);
        const bx = x[at]! + t * dx;
        const by = y[at]! + t * dy;
        let nearest = at;
        let best = Infinity;
        for (let i = 0; i < real; i++) {
          if (neutral(i)) continue;
          const d = (x[i]! - bx) ** 2 + (y[i]! - by) ** 2;
          if (d < best) {
            best = d;
            nearest = i;
          }
        }
        twin(bx, by, n2[0], n2[1], nearest);
      }
    }
  }
  const far = (i: number, j: number, limit = theatre.maxEdgeKm) =>
    Math.hypot(x[i]! - x[j]!, y[i]! - y[j]!) > limit;
  // A long edge can span a bay between coastal towns. Dropping the
  // adjoining faces can leave the *land* between two ports uncoloured.
  // Only relax the limit for explicitly modelled bays with open water
  // throughout the middle of the crossing, never for an inland gap.
  const inRange = (i: number, j: number) => {
    if (!far(i, j)) return true;
    if (!land || !theatre.maxSeaEdgeKm || far(i, j, theatre.maxSeaEdgeKm)) return false;
    for (let n = 2; n <= 8; n++) {
      const f = n / 10;
      if (land(wrapLon(lon[i]! * (1 - f) + lon[j]! * f), lat[i]! * (1 - f) + lat[j]! * f))
        return false;
    }
    return true;
  };
  const sourcesInRange = ([a, b, c]: Triangle) =>
    !far(src[a]!, src[b]!) && !far(src[b]!, src[c]!) && !far(src[c]!, src[a]!);
  const { triangles: faces, blocked } = triangulate(x, y, neutral);
  // On the globe the country mask cuts out neutral territory. Let the
  // fill reach those borders. Without a mask omit blocked faces entirely.
  const triangles = faces.filter((face) => {
    const [a, b, c] = face;
    if (!land && blocked.has(face)) return false;
    if (inRange(a, b) && inRange(b, c) && inRange(c, a)) return true;
    // Near a neutral frontier a synthetic point can push the far edge
    // past the limit and remove both fills all the way back to a town
    // (Grong and Narvik, May 1940). Allow at most one inland extension
    // per end, only on faces clipped to the actual country boundary.
    // The real sources must still meet the original distance limit.
    const outerLimit = theatre.maxEdgeKm + 2 * (theatre.inlandReachKm ?? ONSHORE_KM);
    return (
      theatre.clipToLand &&
      blocked.has(face) &&
      face.some((i) => i < real) &&
      face.some((i) => groundOnly.has(i)) &&
      sourcesInRange(face) &&
      !far(a, b, outerLimit) &&
      !far(b, c, outerLimit) &&
      !far(c, a, outerLimit)
    );
  });
  // A stand-alone reconstruction can only use positions supported by
  // actual places. The map instead traces every shared colour edge and
  // cuts it against the dated neutral countries and overlying campaigns.
  const lineTriangles = triangles.filter(
    (face) => !blocked.has(face) && (face.every((i) => i < real) || sourcesInRange(face)),
  );
  const mesh = { lon, lat, src, triangles, lineTriangles, groundOnly, hull: core };
  meshes.set(theatre, land ? { ...entry, land, coastal: mesh } : { ...entry, plain: mesh });
  return mesh;
}

/**
 * The outside of a reconstruction is a limit of evidence. It is distinct
 * from an A/B contact, even when one side has advanced to the last town.
 * Find it once from whole triangles before splitting them by date. Each
 * interior edge occurs twice. Independent posts and sea fronts have no
 * interpolated land rim.
 */
export function controlLimits(t: FrontTheatre, day: number, land: LandTest): number[][] {
  if (!t.clipToLand) return [];
  const parts = partition(t, day);
  if (parts) return parts.sectors.flatMap((s) => controlLimits(s.theatre, day, land));
  const m = meshOf(t, land);
  if (m.limits) return m.limits;
  const edges = new Map<number, [number, number]>();
  for (const [a, b, c] of m.triangles) {
    const edge = (i: number, j: number) => {
      const key = Math.min(i, j) * m.src.length + Math.max(i, j);
      if (!edges.delete(key)) edges.set(key, [i, j]);
    };
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  const lines: number[][] = [];
  for (const [i, j] of edges.values()) {
    const x = m.lon[i]!,
      y = m.lat[i]!,
      dx = m.lon[j]! - x,
      dy = m.lat[j]! - y;
    // Never soften a real town, or a shoreline merely because the
    // offshore supports approach it. Keep the whole opposing seam sharp.
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const inset = Math.min(0.45, 0.18 / length);
    const a = i < t.places.length ? inset : 0;
    const b = j < t.places.length ? 1 - inset : 1;
    const count = Math.max(1, Math.ceil((length * (b - a)) / 0.06));
    let start: number | undefined;
    for (let k = 0; k <= count; k++) {
      const f = a + ((b - a) * k) / count;
      const mid = f + (0.5 * (b - a)) / count;
      if (k < count && land(wrapLon(x + mid * dx), y + mid * dy)) start ??= f;
      else if (start !== undefined) {
        lines.push([x + start * dx, y + start * dy, x + f * dx, y + f * dy]);
        start = undefined;
      }
    }
  }
  return (m.limits = lines);
}

/* ------------------------------------------------------------------ the line */

const wrapLon = (lon: number) =>
  lon >= -180 && lon < 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180;

/** Evaluate an edge in a fixed direction. Neighbouring faces can traverse
 * it in opposite directions, but the line and both fills need identical cuts. */
function zeroOnEdge(mesh: Mesh, level: number[], i: number, j: number): LonLat {
  if (i > j) [i, j] = [j, i];
  const f = level[i]! / (level[i]! - level[j]!);
  return [
    mesh.lon[i]! + f * (mesh.lon[j]! - mesh.lon[i]!),
    mesh.lat[i]! + f * (mesh.lat[j]! - mesh.lat[i]!),
  ];
}

/** Clip a single zero segment to the left of each edge of the CCW hull.
 * Endpoints already inside retain their identity for joining adjacent faces. */
function inHull(a: LonLat, b: LonLat, hull: LonLat[]): [LonLat, LonLat] | null {
  if (hull.length < 3) return null;
  let start = 0;
  let end = 1;
  for (let i = 0; i < hull.length; i++) {
    const [x, y] = hull[i]!;
    const [u, v] = hull[(i + 1) % hull.length]!;
    const leftA = (u - x) * (a[1] - y) - (v - y) * (a[0] - x);
    const leftB = (u - x) * (b[1] - y) - (v - y) * (b[0] - x);
    if (leftA < -1e-12 && leftB < -1e-12) return null;
    if (leftA < -1e-12) start = Math.max(start, leftA / (leftA - leftB));
    if (leftB < -1e-12) end = Math.min(end, leftA / (leftA - leftB));
    if (end - start < 1e-12) return null;
  }
  const at = (t: number): LonLat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [start === 0 ? a : at(start), end === 1 ? b : at(end)];
}

/**
 * Land intervals along a short segment, in fractions from 0 to 1. Undefined
 * means detailed coastline unavailable here, so use the shared land mask.
 */
export type ShoreSections = (a: LonLat, b: LonLat) => [number, number][] | undefined;

// Follow the same contour through short fjords and channels. Never draw
// straight connectors between unrelated runs, or extend the ends out to sea.
const CHANNEL_KM = 35;

function displayParts(
  line: LonLat[],
  land?: LandTest,
  map?: { shore?: ShoreSections },
): LonLat[][] {
  const maskShore = map && land ? maskSections.get(land) : undefined;
  const parts: LonLat[][] = [];
  let run: LonLat[] = [];
  let water: LonLat[] = [];
  let gap = 0;
  const loop = line[0] === line.at(-1);
  const leading: LonLat[] = [];
  let leadingKm = 0;
  const same = (a: LonLat, b: LonLat) => a[0] === b[0] && a[1] === b[1];
  const append = (point: LonLat) => {
    if (!run.length || !same(run.at(-1)!, point)) run.push(point);
  };
  const sea = (a: LonLat, b: LonLat) => {
    if (same(a, b)) return;
    const dx = Math.abs(b[0] - a[0]);
    const km =
      KM_PER_DEG *
      Math.hypot(Math.min(dx, 360 - dx) * Math.cos(((a[1] + b[1]) * Math.PI) / 360), b[1] - a[1]);
    if (!run.length) {
      // The arbitrary start of a pocket can be in the middle of a
      // channel. Count both halves of that crossing together.
      if (map && loop && !parts.length) {
        leadingKm += km;
        if (leadingKm <= CHANNEL_KM) leading.push(b);
      }
      return;
    }
    gap += km;
    if (map && gap <= CHANNEL_KM) water.push(b);
    else {
      if (run.length > 1) parts.push(run);
      run = [];
      gap = 0;
      water = [];
    }
  };
  const ground = (a: LonLat, b: LonLat) => {
    for (const point of water) append(point);
    water = [];
    gap = 0;
    append(a);
    append(b);
  };

  // Densify before wrapping so Cesium follows the same linear control
  // edges as the fills, even at high latitudes and across the date line.
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i - 1]!;
    const [u, v] = line[i]!;
    const steps = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y)) / (land ? 0.05 : 0.1)),
    );
    const at = (j: number): LonLat => [
      wrapLon(j === steps ? u : x + (u - x) * (j / steps)),
      j === steps ? v : y + (v - y) * (j / steps),
    ];
    let a = at(0);
    for (let j = 1; j <= steps; j++) {
      const b = at(j);
      const intervals = map?.shore?.(a, b) ?? maskShore?.(a, b);
      if (intervals) {
        let prev = a;
        for (const [lo, hi] of intervals) {
          const begin = lo === 0 ? a : at(j - 1 + lo);
          const end = hi === 1 ? b : at(j - 1 + hi);
          sea(prev, begin);
          ground(begin, end);
          prev = end;
        }
        sea(prev, b);
      } else if (!land) ground(a, b);
      else {
        const from = land(...a);
        if (from === land(...b)) {
          if (from) ground(a, b);
          else sea(a, b);
        } else {
          let inside = from ? j - 1 : j;
          let outside = from ? j : j - 1;
          for (let k = 0; k < 12; k++) {
            const mid = (inside + outside) / 2;
            if (land(...at(mid))) inside = mid;
            else outside = mid;
          }
          const cut = at(inside);
          if (from) {
            ground(a, cut);
            sea(cut, b);
          } else {
            sea(a, cut);
            ground(cut, b);
          }
        }
      }
      a = b;
    }
  }
  if (map && loop && run.length && leadingKm + gap <= CHANNEL_KM) {
    for (const point of water) append(point);
    for (const point of leading) append(point);
  }
  if (run.length > 1) parts.push(run);
  if (loop && parts.length > 1 && same(parts[0]![0]!, parts.at(-1)!.at(-1)!))
    parts[0] = parts.pop()!.concat(parts[0]!.slice(1));
  return parts;
}

export interface FrontState {
  /** The front's lines, each a list of [lon, lat]. */
  lines: LonLat[][];
  /** Places beside the line, on either side (indices into the theatre's places). */
  alongA: number[];
  alongB: number[];
}

/**
 * The theatre's front at a moment (days since 1970-01-01 UTC; fractions are hours). Empty
 * outside the theatre's dates.
 */
export function frontAt(
  theatre: FrontTheatre,
  day: number,
  land?: LandTest,
  map?: { shore?: ShoreSections },
): FrontState {
  if (!theatreActive(theatre, day)) return { lines: [], alongA: [], alongB: [] };
  const parts = partition(theatre, day);
  if (parts) {
    const state: FrontState = { lines: [], alongA: [], alongB: [] };
    for (const sector of parts.sectors) {
      const front = frontAt(sector.theatre, day, land, map);
      state.lines.push(...front.lines);
      for (const side of ['alongA', 'alongB'] as const)
        for (const index of front[side]) state[side].push(sector.indices[index]!);
    }
    return state;
  }
  const mesh = meshOf(theatre, land);
  const own = theatre.places.map((p) => placeLevel(p, day, theatre.horizonDays));
  const level = mesh.src.map((i) => own[i]!);
  // Where the line crosses each edge between a place held and one not, and which crossings
  // each connects to (an edge is shared by at most two triangles: at most two links).
  const nodes = new Map<string, { at: LonLat; links: string[]; ends: [number, number] }>();
  const crossing = (i: number, j: number, at: LonLat, clipped: boolean): string => {
    // A clipped endpoint lies inside a face. It must not link to the next
    // triangle across an edge the visible segment never reached.
    const key = clipped ? `rim_${nodes.size}` : i < j ? `${i}_${j}` : `${j}_${i}`;
    if (!nodes.has(key)) nodes.set(key, { at, links: [], ends: [i, j] });
    return key;
  };
  // Traverse the whole contact before any clipping. In particular a
  // pocket can lie entirely beyond the hull of the named places.
  const painted = map && land && theatre.clipToLand;
  for (const [a, b, c] of painted ? mesh.triangles : mesh.lineTriangles) {
    const pa = level[a]! > 0;
    const pb = level[b]! > 0;
    const pc = level[c]! > 0;
    if (pa === pb && pb === pc) continue;
    // The vertex on its own side, and the two edges from it that the line crosses.
    const [lone, u, v] = pa === pb ? [c, a, b] : pa === pc ? [b, a, c] : [a, b, c];
    const p = zeroOnEdge(mesh, level, lone, u);
    const q = zeroOnEdge(mesh, level, lone, v);
    const rim = mesh.groundOnly;
    const segment =
      !painted && (rim.has(a) || rim.has(b) || rim.has(c)) ? inHull(p, q, mesh.hull) : [p, q];
    if (!segment) continue;
    const k1 = crossing(lone, u, segment[0]!, segment[0] !== p);
    const k2 = crossing(lone, v, segment[1]!, segment[1] !== q);
    nodes.get(k1)!.links.push(k2);
    nodes.get(k2)!.links.push(k1);
  }

  const seen = new Set<string>();
  const walk = (start: string): { line: LonLat[]; closed: boolean } => {
    const line: LonLat[] = [];
    let prev: string | null = null;
    let at: string | null = start;
    let closed = false;
    while (at && !seen.has(at)) {
      seen.add(at);
      const node: { at: LonLat; links: string[] } = nodes.get(at)!;
      line.push(node.at);
      const next: string | undefined = node.links.find((l) => l !== prev && !seen.has(l));
      if (!next && node.links.length === 2 && node.links.includes(start) && line.length > 2)
        closed = true;
      prev = at;
      at = next ?? null;
    }
    return { line, closed };
  };
  const raw: Array<{ line: LonLat[]; closed: boolean }> = [];
  for (const [key, node] of nodes)
    if (node.links.length === 1 && !seen.has(key)) raw.push(walk(key));
  for (const key of nodes.keys()) if (!seen.has(key)) raw.push(walk(key));

  const lines: LonLat[][] = [];
  for (const { line, closed } of raw) {
    if (line.length < 2) continue;
    if (closed) line.push(line[0]!);
    if (!theatre.clipToLand) lines.push(...displayParts(line));
    else if (land) lines.push(...displayParts(line, land, map));
    else lines.push(line.map(([x, y]): LonLat => [wrapLon(x), y]));
  }
  // The places beside the line: the two ends of every crossing that is on the map.
  const alongA = new Set<number>();
  const alongB = new Set<number>();
  const clip = !!land && theatre.clipToLand;
  for (const node of nodes.values()) {
    if (clip && !land!(wrapLon(node.at[0]), node.at[1])) continue;
    for (const i of node.ends) {
      const place = mesh.src[i]!;
      if (!unnamed(theatre.places[place]!)) (level[i]! > 0 ? alongA : alongB).add(place);
    }
  }
  return { lines, alongA: [...alongA], alongB: [...alongB] };
}

/**
 * The ground each side holds inside the theatre at a moment, as small polygons (the mesh's
 * triangles, cut along the front) of [lon, lat]; longitudes run on from the theatre's middle,
 * so they may pass ±180. Not clipped to land: the map paints them only over countries.
 */
export function controlAreas(
  theatre: FrontTheatre,
  day: number,
  land?: LandTest,
): { a: LonLat[][]; b: LonLat[][] } {
  const a: LonLat[][] = [];
  const b: LonLat[][] = [];
  if (!theatreActive(theatre, day)) return { a, b };
  const parts = partition(theatre, day);
  if (parts) {
    for (const sector of parts.sectors) {
      const held = controlAreas(sector.theatre, day, land);
      a.push(...held.a);
      b.push(...held.b);
    }
    for (const { place, area } of parts.posts) (heldByA(place, day) ? a : b).push(area);
    return { a, b };
  }
  const mesh = meshOf(theatre, land);
  const own = theatre.places.map((p) => placeLevel(p, day, theatre.horizonDays));
  const level = mesh.src.map((i) => own[i]!);
  const at = (i: number): LonLat => [mesh.lon[i]!, mesh.lat[i]!];
  for (const face of mesh.triangles) {
    const [i, j, k] = face;
    const pi = level[i]! > 0;
    const pj = level[j]! > 0;
    const pk = level[k]! > 0;
    if (pi === pj && pj === pk) {
      (pi ? a : b).push([at(i), at(j), at(k)]);
      continue;
    }
    const [lone, u, v] = pi === pj ? [k, i, j] : pi === pk ? [j, i, k] : [i, j, k];
    const c1 = zeroOnEdge(mesh, level, lone, u);
    const c2 = zeroOnEdge(mesh, level, lone, v);
    const loneIsA = level[lone]! > 0;
    (loneIsA ? a : b).push([at(lone), c1, c2]);
    (loneIsA ? b : a).push([at(u), at(v), c2, c1]);
  }
  return { a, b };
}

/**
 * Which side holds a point at a moment, as the map paints it: 'a', 'b', or null where the
 * theatre has nothing to say (out of its reach, or not its dates).
 */
export function holderAt(
  theatre: FrontTheatre,
  day: number,
  lon: number,
  lat: number,
  land?: LandTest,
): 'a' | 'b' | null {
  const areas = controlAreas(theatre, day, land);
  const inside = (poly: LonLat[], x: number) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [x1, y1] = poly[i]!;
      const [x2, y2] = poly[j]!;
      // The ray test is half-open. Include vertices on the outer rim too, allowing
      // for the tiny round-off when the mesh unwraps a town's longitude.
      if (Math.abs(x1 - x) < 1e-10 && Math.abs(y1 - lat) < 1e-10) return true;
      if (y1 > lat !== y2 > lat && x < x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1)) hit = !hit;
    }
    return hit;
  };
  // The areas' longitudes run on from the theatre's middle: try the point a turn either way.
  for (const x of [lon, lon + 360, lon - 360]) {
    if (areas.a.some((poly) => inside(poly, x))) return 'a';
    if (areas.b.some((poly) => inside(poly, x))) return 'b';
  }
  return null;
}

/** Places that are held by a different side at `dayB` than at `dayA`. */
export function changesBetween(
  theatre: FrontTheatre,
  dayA: number,
  dayB: number,
): { toA: string[]; toB: string[] } {
  const toA: string[] = [];
  const toB: string[] = [];
  for (const p of theatre.places) {
    if (unnamed(p)) continue;
    const before = heldByA(p, dayA);
    const after = heldByA(p, dayB);
    if (before !== after) (after ? toA : toB).push(p.name);
  }
  return { toA, toB };
}

/** Places that changed hands within `days` before the moment, latest first. */
export function recentChanges(
  theatre: FrontTheatre,
  day: number,
  days: number,
): Array<{ place: string; day: number; to: 'a' | 'b' }> {
  const out: Array<{ place: string; day: number; to: 'a' | 'b' }> = [];
  for (const p of theatre.places)
    for (const [from, to] of unnamed(p) ? [] : p.held) {
      if (from >= theatre.start && from <= day && from > day - days)
        out.push({ place: p.name, day: from, to: 'a' });
      if (to <= theatre.end && to <= day && to > day - days)
        out.push({ place: p.name, day: to, to: 'b' });
    }
  return out.sort((a, b) => b.day - a.day);
}

/* ------------------------------------------------------------------ land mask */

export interface LandMaskData {
  /** Cell size in degrees. */
  res: number;
  /** One string per row, south to north: run lengths in base 36, sea first, joined by ".". */
  rows: string[];
}

// Only a test decoded from the shared grid has known cell boundaries.
const maskSections = new WeakMap<LandTest, ShoreSections>();

/** A land test from the run-length mask (packages/shared/src/data/fronts/land-mask.json). */
export function landTestFrom(mask: LandMaskData): LandTest {
  const w = Math.round(360 / mask.res);
  const h = mask.rows.length;
  const bits = new Uint8Array(w * h);
  mask.rows.forEach((row, r) => {
    if (!row) return;
    let x = 0;
    let land = false;
    for (const run of row.split('.')) {
      const len = parseInt(run, 36);
      if (land) bits.fill(1, r * w + x, r * w + x + len);
      x += len;
      land = !land;
    }
  });
  const lat0 = -(h * mask.res) / 2;
  const land: LandTest = (lon, lat) => {
    const r = Math.floor((lat - lat0) / mask.res);
    if (r < 0 || r >= h) return false;
    const c = Math.floor((wrapLon(lon) + 180) / mask.res) % w;
    return bits[r * w + c] === 1;
  };
  if (mask.res === 0.1) {
    // displayParts samples at most 0.05° per axis, so a step can cross
    // only one row and one column boundary. A diagonal can enter and
    // leave a third cell even when both endpoints are at sea.
    const crossing = (a: number, b: number, origin: number) => {
      const next = Math.floor((Math.min(a, b) - origin) / mask.res) + 1;
      const edge = origin + next * mask.res;
      if (edge >= Math.max(a, b) || a === b) return 1;
      const t = (edge - a) / (b - a);
      return t > 1e-10 && t < 1 - 1e-10 ? t : 1;
    };
    const full: [number, number][] = [[0, 1]];
    const empty: [number, number][] = [];
    maskSections.set(land, ([x, y], [u, v]) => {
      const dx = u - x - 360 * Math.round((u - x) / 360);
      const dy = v - y;
      const col = crossing(x, x + dx, -180);
      const row = crossing(y, v, lat0);
      if (col === 1 && row === 1) return land(x + dx / 2, y + dy / 2) ? full : empty;

      const intervals: [number, number][] = [];
      let lo = 0;
      for (const hi of [Math.min(col, row), Math.max(col, row), 1]) {
        if (hi - lo <= 1e-10) continue;
        const mid = (lo + hi) / 2;
        if (land(x + dx * mid, y + dy * mid)) {
          const prev = intervals.at(-1);
          if (prev && prev[1] === lo) prev[1] = hi;
          else intervals.push([lo, hi]);
        }
        lo = hi;
      }
      return intervals;
    });
  }
  return land;
}
