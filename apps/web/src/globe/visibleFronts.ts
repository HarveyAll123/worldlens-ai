/**
 * Clip the reconstructed strokes to the same dated countries and campaign
 * order used by paintZones. Two simultaneous advances can meet inside a
 * country. A stroke underneath the later advance must end at their meeting.
 */
import type { Frontline } from '@worldlens/shared';
import { contains, cutsOn, indexEdges } from './ringEdges';
import { clipLine, type PolityShape, type TerritoryScene } from './territory';

type Point = [number, number, ...number[]];
type Bands = ReturnType<typeof indexEdges>;
type Box = PolityShape['bbox'];
type Zone = TerritoryScene['zones'][number];
function edges(source: PolityShape | Zone['a']) {
  return indexEdges(source, () =>
    Array.isArray(source)
      ? source.map((poly) => poly.flat())
      : (source.fine?.rings ?? source.rings),
  );
}

interface Region {
  shape: PolityShape;
  turn: number;
  bands: Bands;
}

// A gap in the dated rings can be a headland or an island. Keep it
// when the same coast underpaint as paintPolities can reach the run.
// An isolated piece projected across a sea onto a distant, unrelated
// shore has no neighbouring campaign colour and must not be drawn.
function nearCoast(line: Point[], eligible: Set<PolityShape>) {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity;
  for (const [x, y] of line) {
    const lon = x + 360 * Math.round((line[0]![0] - x) / 360);
    w = Math.min(w, lon);
    e = Math.max(e, lon);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  for (const shape of eligible) {
    const [left, bottom, right, top] = shape.bbox;
    const r = shape.reach;
    if (!r || s > top + r || n < bottom - r) continue;
    const bounds: Box = [w - r, s - r, e + r, n + r];
    for (let turn = Math.ceil((w - r - right) / 360) * 360; turn <= e + r - left; turn += 360) {
      const coast = shape.fine?.coast ?? shape.coast;
      if (coast.some((l) => clipLine(l, turn, bounds).length)) return true;
    }
  }
  return false;
}

function clip(
  line: Point[],
  countries: PolityShape[],
  eligible: Set<PolityShape>,
  later: Zone[],
  hasFills: boolean,
): Point[][] {
  // Cull once per run instead of testing every country at every vertex.
  let minY = Infinity,
    maxY = -Infinity,
    minX = Infinity,
    maxX = -Infinity;
  for (const [x, y] of line) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }
  const near = countries.filter(
    ({ bbox: [w, s, e, n] }) =>
      n >= minY &&
      s <= maxY &&
      (maxX - minX > 180 || Math.ceil((minX - e) / 360) * 360 <= maxX - w),
  );
  const parts: Point[][] = [];
  const painted = new Set<Point[]>();
  let run: Point[] | undefined;
  for (let i = 1; i < line.length; i++) {
    const from = line[i - 1]!,
      to = line[i]!;
    const [x, y] = from;
    const dx = to[0] - x - 360 * Math.round((to[0] - x) / 360),
      dy = to[1] - y;
    if (!dx && !dy) continue;
    const cuts = [0, 1];
    const shapes: Region[] = [];
    const covers: Array<{ bands: Bands; turn: number; paint: PolityShape[] }> = [];
    const west = Math.min(x, x + dx),
      east = Math.max(x, x + dx);
    const south = Math.min(y, y + dy),
      north = Math.max(y, y + dy);
    const turns = ([w, s, e, n]: Box, add: (turn: number) => void) => {
      if (n < south || s > north) return;
      for (let t = Math.ceil((west - e) / 360) * 360; t <= east - w; t += 360) add(t);
    };
    for (const shape of near)
      turns(shape.bbox, (turn) => {
        const bands = edges(shape);
        cutsOn(cuts, bands, x - turn, y, dx, dy);
        shapes.push({ shape, bands, turn });
      });
    for (const z of later)
      turns(z.bbox, (turn) => {
        for (const [held, paint] of [
          [z.a, z.paintA],
          [z.b, z.paintB],
        ] as const) {
          if (!held.length || !shapes.some((r) => paint.includes(r.shape))) continue;
          const bands = edges(held);
          cutsOn(cuts, bands, x - turn, y, dx, dy);
          covers.push({ bands, turn, paint });
        }
      });
    const at = (t: number): Point => {
      if (!t) return from;
      if (t === 1) return to;
      const lon = x + dx * t;
      return [lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon, y + dy * t];
    };
    cuts.sort((a, b) => a - b);
    let begin = 0;
    for (let j = 1; j < cuts.length; j++) {
      const end = cuts[j]!;
      if (end - begin < 1e-10) continue;
      const mid = (begin + end) / 2,
        lon = x + mid * dx,
        lat = y + mid * dy;
      const p = shapes.findLast((r) => contains(r.bands, lon - r.turn, lat))?.shape;
      // An unmapped stretch has no contrary claim. Keep its recorded
      // contact, especially where the dated coastline is incomplete.
      if (
        p &&
        (!eligible.has(p) ||
          covers.some((c) => c.paint.includes(p) && contains(c.bands, lon - c.turn, lat)))
      ) {
        if (run && begin > 0) run.push(at(begin));
        run = undefined;
      } else {
        if (!run) parts.push((run = [at(begin)]));
        if (p) painted.add(run);
        if (end >= 1 - 1e-10) run.push(to);
      }
      begin = end;
    }
  }
  // When a pocket is cut, its arbitrary first vertex isn't another break.
  if (
    parts.length > 1 &&
    parts[0]![0] === line[0] &&
    parts.at(-1)!.at(-1) === line.at(-1) &&
    line[0]![0] === line.at(-1)![0] &&
    line[0]![1] === line.at(-1)![1]
  ) {
    const tail = parts.pop()!;
    const joined = tail.concat(parts[0]!.slice(1));
    if (painted.has(tail) || painted.has(parts[0]!)) painted.add(joined);
    parts[0] = joined;
  }
  return hasFills ? parts.filter((part) => painted.has(part) || nearCoast(part, eligible)) : parts;
}

export function visibleFronts(fronts: Frontline[], scene: TerritoryScene): Frontline[] {
  const out: Frontline[] = [];
  for (const f of fronts) {
    const i = scene.zones.findIndex((z) => 'front-' + z.id === f.id);
    const z = scene.zones[i];
    // Maritime perimeters intentionally run through open sea. Ceasefires
    // and other independent records have no corresponding control mesh.
    if (!z || z.maritime) {
      out.push(f);
      continue;
    }
    const eligible = new Set([...z.paintA, ...z.paintB]);
    const later = scene.zones
      .slice(i + 1)
      .filter(
        (next) =>
          next.paintA.some((p) => eligible.has(p)) || next.paintB.some((p) => eligible.has(p)),
      );
    const lines =
      f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const coordinates = lines.flatMap((line) =>
      clip(line, scene.polities, eligible, later, !!(z.a.length || z.b.length)),
    );
    if (coordinates.length) out.push({ ...f, geometry: { type: 'MultiLineString', coordinates } });
  }
  return out;
}
