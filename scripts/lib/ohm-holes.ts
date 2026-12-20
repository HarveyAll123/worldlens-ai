/**
 * Locate empty inland faces in a series of OHM outlines, for review before
 * applying corrections. Closed gaps may be genuine unclaimed or disputed
 * land. The geometry alone cannot establish sovereignty.
 */
import type { LandTest } from '../../packages/shared/src/fronts';
import { insideRings, ringFrom, stitchRings, unwrapRing } from '../../packages/shared/src/rings';
import type { Box, PolityRow } from './ohm-patches';

export interface InlandHole {
  /** Way IDs in traversal order (absolute IDs, not deltas). */
  ways: number[];
  /** The unique owner of each way, in the same order. */
  owners: string[];
  neighbors: string[];
  /** Inclusive start and exclusive end, 9999-12-31 if still open. */
  start: string;
  end: string;
  /** Names covering all interior samples immediately before and after. */
  before: string[];
  after: string[];
  /** Approximate square kilometres. */
  area: number;
  bbox: Box;
  /** A sampled interior land point. */
  lat: number;
  lon: number;
}

const first = '1800-01-01';
const open = '9999-12-31';
const full = (s: string) => (s.length === 4 ? s + '-01-01' : s.length === 7 ? s + '-01' : s);

interface Boundary {
  row: PolityRow;
  ids: number[];
  start: string;
  end: string;
  rings?: number[][];
}
type Sample = { lon: number; lat: number };
interface Face {
  ways: number[];
  bbox: Box;
  area: number;
  samples: Sample[];
  spans: { start: string; end: string; owners: string[] }[];
}

/** Sample between paired intersections, so a narrow or concave polygon
 * does not lose its interior point to an exterior centroid. */
function faceOf(ways: number[], ring: number[], isLand: LandTest): Face | null {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity,
    twice = 0;
  for (let k = 0; k + 3 < ring.length; k += 2) {
    const x = ring[k]!,
      y = ring[k + 1]!;
    w = Math.min(w, x);
    s = Math.min(s, y);
    e = Math.max(e, x);
    n = Math.max(n, y);
    twice += x * ring[k + 3]! - y * ring[k + 2]!;
  }
  // Walks with the exterior to their left have negative area. Ignore
  // sub-resolution loops and ambiguous antimeridian or polar outlines.
  const area = twice * 0.5 * 111.2 ** 2 * Math.cos(((s + n) * Math.PI) / 360);
  if (area < 0.1 || w < -180 || e > 180 || e - w > 180) return null;
  const points: (Sample & { width: number })[] = [];
  for (let row = 0; row < 9; row++) {
    const lat = s + ((n - s) * (row + 0.5)) / 9;
    const xs: number[] = [];
    for (let k = 0; k + 3 < ring.length; k += 2) {
      const x = ring[k]!,
        y = ring[k + 1]!,
        v = ring[k + 3]!;
      if (y > lat !== v > lat) xs.push(x + ((ring[k + 2]! - x) * (lat - y)) / (v - y));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const lo = xs[i]!,
        width = xs[i + 1]! - lo;
      if (width <= 0) continue;
      for (const f of [0.5, 0.2, 0.8]) {
        const lon = lo + width * f;
        if (isLand(lon, lat)) points.push({ lon, lat, width });
      }
    }
  }
  if (!points.length) return null;
  points.sort((a, b) => b.width - a.width);
  return { ways, bbox: [w, s, e, n], area, samples: points, spans: [] };
}

function covers(p: Boundary, coarse: number[][], { lon, lat }: Sample): boolean {
  const [w, s, e, n] = p.row[5];
  if (lat < s || lat > n || (e - w < 180 && (lon < w || lon > e))) return false;
  const clip = p.row[8];
  if (clip && (lon < clip[0] || lat < clip[1] || lon > clip[2] || lat > clip[3])) return false;
  p.rings ??= stitchRings(p.ids.map((id) => coarse[id]!))
    .map(unwrapRing)
    .filter((r): r is number[] => !!r);
  return insideRings(p.rings, lon, lat);
}

/** Subtract every period where any state or carried background already
 * paints a sample. Keep before/after empty when samples disagree. */
function uncovered(face: Face, boundaries: Boundary[], coarse: number[][], out: InlandHole[]) {
  const { ways, bbox, area, samples } = face;
  const { lon, lat } = samples[0]!;
  const [w, s, e, n] = bbox;
  const nearby = boundaries.filter(({ row }) => {
    const [a, b, c, d] = row[5];
    return b <= n && d >= s && (c - a >= 180 || (a <= e && c >= w));
  });
  const coverage = new Map<Boundary, boolean>();
  const touches = (p: Boundary) => {
    if (!coverage.has(p))
      coverage.set(
        p,
        samples.some((pt) => covers(p, coarse, pt)),
      );
    return coverage.get(p)!;
  };
  const holders = (date: string, before: boolean) => {
    if (date === open) return [];
    const names = new Set<string>();
    for (const p of nearby) {
      const active = before ? p.start < date && date <= p.end : p.start <= date && date < p.end;
      if (active && samples.every((pt) => covers(p, coarse, pt))) names.add(p.row[0]);
    }
    return [...names].sort();
  };
  for (const span of face.spans) {
    const { owners, end } = span;
    let start = span.start;
    const emit = (to: string) => {
      if (to <= start) return;
      out.push({
        ways: [...ways],
        owners: [...owners],
        neighbors: [...new Set(owners)].sort(),
        start,
        end: to,
        before: holders(start, true),
        after: holders(to, false),
        area,
        bbox: [...bbox],
        lat,
        lon,
      });
    };
    // Boundaries are sorted by start. One enduring cover often rules
    // out a whole face, including all later changes in nearby outlines.
    for (const p of nearby) {
      if (p.start >= end) break;
      if (p.end <= start || !touches(p)) continue;
      emit(p.start);
      start = p.end;
      if (start >= end) break;
    }
    emit(end);
  }
}

interface Arc {
  way: number;
  a: string;
  b: string;
  forward: boolean;
  heading: number;
  seen: boolean;
}

/** Create both directions of one way. Use exact joins and skip a
 * repeated endpoint when determining the turn at a junction. */
function arc(way: number, line: number[], forward: boolean): Arc {
  const i = forward ? 0 : line.length - 2,
    j = forward ? line.length - 2 : 0,
    step = forward ? 2 : -2;
  const x = line[i]!,
    y = line[i + 1]!;
  let k = i;
  while (k !== j && line[k] === x && line[k + 1] === y) k += step;
  return {
    way,
    a: x + ',' + y,
    b: line[j] + ',' + line[j + 1],
    forward,
    heading: Math.atan2(line[k + 1]! - y, line[k]! - x),
    seen: false,
  };
}

/**
 * Sweep dated relations to identify exact closed walks of single-owner
 * inland ways. The optional classes are those in ways-coarse.json.
 * Carried rows affect occupancy only, never political border ownership.
 * Tests apply to the coarse rendered outlines, not to fine geometry.
 */
export function inlandHoles(
  rows: PolityRow[],
  carried: PolityRow[],
  coarse: number[][],
  isLand: LandTest,
  classes?: string,
): InlandHole[] {
  const today = new Date().toISOString().slice(0, 10);
  const boundary = (row: PolityRow): Boundary => {
    let id = 0;
    const ids = row[6].map((delta) => (id += delta));
    const until = row[2] ? full(row[2]) : open;
    return { row, ids, start: full(row[1]), end: until > today ? open : until };
  };
  const states = rows.map(boundary);
  const all = [...states, ...carried.map(boundary)]
    .filter((p) => p.start <= today && p.end >= first && p.start < p.end)
    .sort((a, b) => a.start.localeCompare(b.start));
  // A relation contributes at most one vote per way. At count one the
  // XOR of active row indices identifies the single remaining owner.
  const changes = new Map<string, { index: number; delta: number }[]>();
  const change = (day: string, index: number, delta: number) => {
    const list = changes.get(day) ?? [];
    list.push({ index, delta });
    changes.set(day, list);
  };
  states.forEach(({ start, end }, i) => {
    if (start > today || end <= first || end <= start) return;
    change(start < first ? first : start, i, 1);
    if (end < open) change(end, i, -1);
  });
  const dates = [...changes.keys()].sort();
  const counts = new Int32Array(coarse.length),
    owner = new Int32Array(coarse.length);
  const arcs = coarse.map((line, id) => {
    if (!line || line.length < 4) return;
    if (
      classes ? classes[id] !== '2' : !line.every((x, k) => k % 2 === 1 || isLand(x, line[k + 1]!))
    )
      return;
    return [arc(id, line, true), arc(id, line, false)];
  });
  const singles = new Set<number>();
  const faces = new Map<string, Face | null>();
  for (let i = 0; i < dates.length; i++) {
    const start = dates[i]!,
      end = dates[i + 1] ?? open;
    for (const { index, delta } of changes.get(start)!) {
      for (const w of new Set(states[index]!.ids)) {
        if (!arcs[w]) continue;
        counts[w] = counts[w]! + delta;
        owner[w] = owner[w]! ^ index;
        if (counts[w] === 1) singles.add(w);
        else singles.delete(w);
      }
    }
    const links = new Map<string, Arc[]>();
    for (const w of singles)
      for (const a of arcs[w]!) {
        a.seen = false;
        const list = links.get(a.a) ?? [];
        list.push(a);
        links.set(a.a, list);
      }
    for (const list of links.values()) list.sort((a, b) => a.heading - b.heading || a.way - b.way);
    // At each end, follow the first clockwise turn from the reverse
    // direction. This traces the face on the left of the incoming way.
    for (const list of links.values())
      for (const initial of list) {
        if (initial.seen) continue;
        const path: Arc[] = [];
        let a = initial;
        while (!a.seen) {
          a.seen = true;
          path.push(a);
          const next = links.get(a.b)!;
          const back = next.findIndex((b) => b.way === a.way && b.forward !== a.forward);
          a = next[(back + next.length - 1) % next.length]!;
        }
        // Open spurs walk the same edge twice. Reject those walks and
        // any that visit a junction twice, including pinched polygons.
        if (
          a !== initial ||
          new Set(path.map((v) => v.way)).size !== path.length ||
          new Set(path.map((v) => v.a)).size !== path.length
        )
          continue;
        const key = path
          .map((v) => (v.forward ? v.way : ~v.way))
          .sort((a, b) => a - b)
          .join(',');
        if (!faces.has(key)) {
          const ring = unwrapRing(
            ringFrom(
              path.map((v) => [v.way, v.forward]),
              (id) => coarse[id]!,
            ),
          );
          faces.set(
            key,
            ring
              ? faceOf(
                  path.map((v) => v.way),
                  ring,
                  isLand,
                )
              : null,
          );
        }
        const face = faces.get(key);
        if (!face) continue;
        const owners = face.ways.map((id) => states[owner[id]!]!.row[0]);
        const prev = face.spans.at(-1);
        if (prev && prev.end === start && owners.every((v, k) => v === prev.owners[k]))
          prev.end = end;
        else face.spans.push({ start, end, owners });
      }
  }
  const out: InlandHole[] = [];
  for (const face of faces.values()) if (face) uncovered(face, all, coarse, out);
  return out.sort((a, b) => a.start.localeCompare(b.start) || b.area - a.area);
}
