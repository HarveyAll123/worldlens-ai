/**
 * Locate hard ends of the reconstruction, independently of the red strokes
 * checked by audit-front-coverage.ts. Edges shared by any two polygons of a
 * campaign cancel, including the A/B interface. Test the remaining edges
 * on both sides against the dated country, coast and other wars' paint.
 * Also probe detached land rings for paint with no local supporting place.
 *
 * These are review candidates, not evidence of a border or a missing battle.
 * The low-resolution map excludes small islands. Maritime influence can be
 * intentional, so those campaigns are labelled separately.
 *
 *   pnpm exec tsx scripts/audit-control-edges.ts
 *   pnpm exec tsx scripts/audit-control-edges.ts --date 1939-11-30 --json
 *   pnpm exec tsx scripts/audit-control-edges.ts --theatre western-desert --daily
 *   pnpm exec tsx scripts/audit-control-edges.ts --date 1939-11-30 --detail --step-km 1
 *
 * Default dates are each campaign's first, last and transfer days. --changes
 * includes other campaigns' transfers and changes in occupations and polities.
 * --detail uses the full country ways and OSM coast to verify rim samples.
 * Island candidates are still drawn from the far-zoom land rings.
 */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { decodeDetail, type DetailIndex } from '../apps/web/src/globe/detailLand';
import { decodeLand, type LandCellIndex, type LandRing } from '../apps/web/src/globe/land';
import { activeOn, parseOhmIndex, type OhmPolity, type OhmWays } from '../apps/web/src/globe/ohm';
import { contains, indexEdges } from '../apps/web/src/globe/ringEdges';
import { territoryScene, warZone, type TerritoryScene } from '../apps/web/src/globe/territory';
import { controlAt, FRONT_THEATRES, OCCUPATIONS } from '../packages/shared/src/data/fronts/index';
import { dayNumber, dayToMs, heldByA, type FrontTheatre } from '../packages/shared/src/fronts';
import type { LonLat } from '../packages/shared/src/geo';

const { values } = parseArgs({
  options: {
    theatre: { type: 'string' },
    date: { type: 'string' },
    daily: { type: 'boolean' },
    changes: { type: 'boolean' },
    detail: { type: 'boolean' },
    hour: { type: 'string', default: '0' },
    'step-km': { type: 'string', default: '3' },
    json: { type: 'boolean' },
  },
});
const step = Number(values['step-km']);
const hour = Number(values.hour);
if (!(step >= 0.01 && step <= 10)) throw Error('--step-km must be between 0.01 and 10');
if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw Error('Expected hour 0–23 UTC');
if ([values.changes, values.daily, values.date !== undefined].filter(Boolean).length > 1)
  throw Error('Choose only one of --changes, --daily and --date YYYY-MM-DD');
const pattern = new RegExp(values.theatre ?? '.', 'i');
const read = async (path: string) =>
  JSON.parse(
    await readFile(new URL('../apps/web/public/data/' + path + '.json', import.meta.url), 'utf8'),
  );
const index = parseOhmIndex(await read('ohm/polities'));
const coarse = (await read('ohm/ways-coarse')) as OhmWays;
const world = decodeLand(await read('land/low'));
const coast = indexEdges(world.land, () => world.land.map((r) => r.flat), 24);
const lakes = indexEdges(world.lakes, () => world.lakes.map((r) => r.flat), 24);
const coarseLand = (x: number, y: number) => contains(coast, x, y) && !contains(lakes, x, y);
const detail = values.detail ? await detailedMap() : null;
const onLand = detail?.onLand ?? coarseLand;
const dayOf = (s: string) => dayNumber(Date.parse(s));
const iso = (d: number) => new Date(dayToMs(d)).toISOString().slice(0, 10);
const wrap = (x: number) => x - 360 * Math.floor((x + 180) / 360);
const cos = (y: number) => Math.cos((y * Math.PI) / 180);
type Zone = TerritoryScene['zones'][number];
type Box = Zone['bbox'];
type Side = 'a' | 'b';
const near = ([w, s, e, n]: Box, [a, b, c, d]: Box) =>
  s <= d && b <= n && Math.ceil((w - c) / 360) * 360 <= e - a;

// Decode the same subcells and lake masks as DetailLand. Resolve on
// demand instead of fetching every box crossed by the Pacific perimeter.
async function detailedMap() {
  const fine = new Map<number, number[]>();
  for (const tile of index.tiles) {
    const { ways } = (await read('ohm/ways-' + tile)) as { ways: Record<string, number[]> };
    for (const [key, line] of Object.entries(ways)) fine.set(Number(key), line);
  }
  const high = (await read('land-detail/cells')) as DetailIndex;
  const medium = (await read('land/cells')) as LandCellIndex;
  if (high.level !== medium.level) throw Error('Mismatched coastline and lake tiles');
  const factor = 2 ** (high.sublevel - high.level);
  const size = high.deg / factor;
  const bands = (rings: LandRing[]) => indexEdges(rings, () => rings.map((r) => r.flat), 128);
  const load = (key: number) => {
    const name = 'c' + (key % high.cols) + '_' + Math.floor(key / high.cols);
    const file = (path: string) =>
      readFileSync(new URL('../apps/web/public/data/' + path, import.meta.url));
    const group =
      high.kinds[key] === '2'
        ? decodeDetail(gunzipSync(file('land-detail/' + name + '.bin')), factor ** 2, high.scale)
        : null;
    const water =
      medium.kinds[key] === '2'
        ? bands(decodeLand(JSON.parse(file('land/' + name + '.json').toString('utf8'))).lakes)
        : null;
    return { group, water };
  };
  const cache = new Map<number, ReturnType<typeof load>>();
  const onLand = (x: number, y: number) => {
    const i = Math.floor((x + 180) / size),
      j = Math.floor((y + 90) / size);
    const key = Math.floor(j / factor) * high.cols + Math.floor(i / factor);
    if (high.kinds[key] === '0') return false;
    if (high.kinds[key] === '1' && medium.kinds[key] !== '2') return true;
    const item = cache.get(key) ?? load(key);
    cache.delete(key);
    cache.set(key, item);
    // A single Pacific day can visit hundreds of groups. A smaller
    // cache repeatedly inflates the entire ocean on the next day.
    if (cache.size > 384) cache.delete(cache.keys().next().value!);
    if (item.water && contains(item.water, x, y)) return false;
    const tile = item.group?.((j % factor) * factor + (i % factor)) ?? 'land';
    return typeof tile === 'string' ? tile === 'land' : contains(bands(tile.land), x, y);
  };
  return { fine, onLand };
}

// Release cached fine shapes and edge indexes when a country version expires.
let copies = new Map<OhmPolity, OhmPolity>();
function outlines(date: string) {
  const active = activeOn(index.polities, date),
    carried = activeOn(index.carried, date);
  if (!detail) return { active, carried };
  const current = new Map<OhmPolity, OhmPolity>();
  const copy = (p: OhmPolity) => {
    const q = copies.get(p) ?? { ...p };
    current.set(p, q);
    return q;
  };
  const result = { active: active.map(copy), carried: carried.map(copy) };
  copies = current;
  return result;
}

function schedule() {
  const selected = new Map<number, Map<string, FrontTheatre>>();
  const changes = new Set<number>();
  if (values.date !== undefined) {
    const day = dayOf(values.date);
    if (!Number.isInteger(day) || iso(day) !== values.date)
      throw Error('Expected --date YYYY-MM-DD');
    changes.add(day);
  } else if (values.changes) {
    for (const p of [...index.carried, ...index.polities]) {
      changes.add(dayOf(p.start));
      if (p.end) changes.add(dayOf(p.end));
    }
    for (const o of OCCUPATIONS) {
      changes.add(dayOf(o.from));
      changes.add(dayOf(o.to));
    }
    for (const t of FRONT_THEATRES) {
      changes.add(t.start);
      changes.add(t.end);
      changes.add(t.end + 1);
      for (const p of t.places)
        for (const d of p.held.flat()) if (d >= t.start && d <= t.end) changes.add(d);
    }
  }
  for (const t of FRONT_THEATRES) {
    if (!pattern.test(t.id)) continue;
    const add = (d: number) => {
      if (d < t.start || d > t.end) return;
      let list = selected.get(d);
      if (!list) selected.set(d, (list = new Map()));
      list.set(t.id, t);
    };
    if (values.daily) for (let d = t.start; d <= t.end; d++) add(d);
    else if (changes.size) for (const d of changes) add(d);
    else {
      add(t.start);
      add(t.end);
      for (const p of t.places) for (const d of p.held.flat()) add(d);
    }
  }
  if (!selected.size) throw Error('No matching campaigns or dates');
  return [...selected].sort(([a], [b]) => a - b);
}

type Edge = { from: LonLat; to: LonLat; side: Side; hole?: Hole };
type Hole = { box: Box; km2: number; neutral: string[]; visibleKm: number };

// Reuse the exact shared vertices of controlAreas. Never round together a
// narrow sliver and its neighbour. Orient the occupied side to the left.
function perimeter(z: Zone) {
  const edges = new Map<string, Edge>();
  for (const side of ['a', 'b'] as const)
    for (const poly of z[side]) {
      const [x, y] = poly[0]!;
      const [u, v] = poly[1]!;
      const [r, s] = poly[2]!;
      const sign = (u - x) * (s - y) - (v - y) * (r - x);
      // Collinear skirt vertices can produce a face of numerical noise
      // with the opposite winding. It has no occupied side to orient.
      if (Math.abs(sign) < 1e-11) continue;
      let from = poly.at(-1)!;
      let a = from.join(',');
      for (const to of poly) {
        const b = to.join(',');
        const key = a < b ? a + '/' + b : b + '/' + a;
        if (!edges.delete(key))
          edges.set(key, sign > 0 ? { from, to, side } : { from: to, to: from, side });
        from = to;
        a = b;
      }
    }
  return [...edges.values()];
}

// A clockwise rim encloses missing triangles, not an outer boundary.
// At a shared corner follow the first outgoing ray counterclockwise from
// the reverse incoming ray. This keeps the unfilled sector to the right,
// even when an enclosed gap touches the outside at a single vertex.
function enclosed(edges: Edge[], t: FrontTheatre) {
  const next = new Map<string, Edge[]>();
  for (const edge of edges) {
    const key = edge.from.join(',');
    let list = next.get(key);
    if (!list) next.set(key, (list = []));
    list.push(edge);
  }
  const holes: Hole[] = [];
  const seen = new Set<Edge>();
  for (const first of edges) {
    if (seen.has(first)) continue;
    const rim: Edge[] = [];
    let edge = first;
    let twice = 0;
    while (!seen.has(edge)) {
      seen.add(edge);
      rim.push(edge);
      const [x, y] = edge.from,
        [u, v] = edge.to;
      twice += x * v - y * u;
      const options = next.get(edge.to.join(','));
      if (!options?.length) throw Error(t.id + ' has an open control perimeter at ' + edge.to);
      if (options.length === 1) edge = options[0]!;
      else {
        const reverse = Math.atan2(y - v, x - u);
        const turn = ({ to: [a, b] }: Edge) =>
          (Math.atan2(b - v, a - u) - reverse + 2 * Math.PI) % (2 * Math.PI);
        edge = options.reduce((p, q) => (turn(p) < turn(q) ? p : q));
      }
    }
    if (edge !== first) throw Error(t.id + ' has inconsistent control perimeter winding');
    if (twice >= -1e-10) continue;
    const xs = rim.map((e) => e.from[0]),
      ys = rim.map((e) => e.from[1]);
    const box: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const bands = indexEdges(rim, () => [rim.flatMap((e) => e.from)]);
    const neutral = t.places
      .filter(
        (p) => p.neutral && contains(bands, p.lon + 360 * Math.ceil((box[0] - p.lon) / 360), p.lat),
      )
      .map((p) => p.name);
    const km2 = -twice * 0.5 * 111.2 ** 2 * cos((box[1] + box[3]) / 2);
    const hole: Hole = { box, km2, neutral, visibleKm: 0 };
    holes.push(hole);
    for (const e of rim) e.hole = hole;
  }
  return holes;
}

// Like visibleFronts, use the top country at this point, not every
// overlapping claim. Keep the campaign order and both paint masks.
function view(scene: TerritoryScene, zone: Zone) {
  const countries = scene.polities.filter((p) => near(zone.bbox, p.bbox)).reverse();
  const layers = scene.zones.filter((z) => near(zone.bbox, z.bbox)).reverse();
  const country = (x: number, y: number) =>
    countries.find((p) => {
      const [w, s, e, n] = p.bbox;
      if (y < s || y > n) return false;
      for (let u = x + 360 * Math.ceil((w - x) / 360); u <= e; u += 360)
        if (
          contains(
            indexEdges(p, () => p.fine?.rings ?? p.rings),
            u,
            y,
          )
        )
          return true;
      return false;
    });
  const paint = (x: number, y: number, p: (typeof countries)[number], omit?: Zone) => {
    for (const z of layers) {
      if (z === omit) continue;
      const [w, s, e, n] = z.bbox;
      if (y < s || y > n) continue;
      const u = x + 360 * Math.ceil((w - x) / 360);
      if (u > e) continue;
      for (const side of ['b', 'a'] as const) {
        const polys = z[side];
        if (!polys.length || !(side === 'a' ? z.paintA : z.paintB).includes(p)) continue;
        if (
          contains(
            indexEdges(polys, () => polys.map((r) => r.flat())),
            u,
            y,
          )
        )
          return { z, side, color: side === 'a' ? z.colorA : z.colorB };
      }
    }
    return { z: undefined, side: undefined, color: p.color };
  };
  return { country, paint };
}

type Cut = {
  date: string;
  side: Side;
  mask: string;
  km: number;
  lon: number;
  lat: number;
  from: LonLat;
  to: LonLat;
  hole?: Box;
};
function cuts(z: Zone, edges: Edge[], { country, paint }: ReturnType<typeof view>, date: string) {
  const results: Cut[] = [];
  for (const {
    from: [x, y],
    to: [u, v],
    side,
    hole,
  } of edges) {
    const dx = u - x,
      dy = v - y,
      scale = cos((v + y) / 2);
    const km = 111.2 * Math.hypot(dx * scale, dy);
    const count = Math.ceil(km / step);
    // Sample 50 metres to either side. Ignore a coastline, country boundary,
    // or another campaign covering both sides of an otherwise exposed rim.
    const nx = (-dy * 0.05) / (km * scale),
      ny = (dx * scale * 0.05) / km;
    const point = (t: number): LonLat => [wrap(x + dx * t), y + dy * t];
    let run: Cut | undefined;
    for (let i = 0; i < count; i++) {
      const [lon, lat] = point((i + 0.5) / count);
      const a = wrap(lon + nx),
        b = lat + ny,
        c = wrap(lon - nx),
        d = lat - ny;
      if (onLand(a, b) && onLand(c, d)) {
        const p = country(a, b);
        if (p && (side === 'a' ? z.paintA : z.paintB).includes(p) && p === country(c, d)) {
          const inner = paint(a, b, p);
          if (inner.z === z && inner.side === side) {
            const outer = paint(c, d, p);
            if (outer.z !== z && outer.color !== inner.color) {
              if (!run || run.mask !== p.name)
                results.push(
                  (run = {
                    date,
                    side,
                    mask: p.name,
                    km: 0,
                    lon,
                    lat,
                    from: point(i / count),
                    to: point(i / count),
                    hole: hole?.box,
                  }),
                );
              run.km += km / count;
              if (hole) hole.visibleKm += km / count;
              run.to = point((i + 1) / count);
              [run.lon, run.lat] = point((i + 1) / count - run.km / (2 * km));
              continue;
            }
          }
        }
      }
      run = undefined;
    }
  }
  return results;
}

// A whole island can be painted without the mesh perimeter touching it.
// Probe the widest inland interval on three chords of each small land ring.
// Exclude continents, rings crossing the date line, and lakes.
function probes({ flat, bbox: [, s, , n] }: LandRing) {
  const points: LonLat[] = [];
  for (const f of [0.5, 0.25, 0.75]) {
    const lat = s + (n - s) * f;
    const xs: number[] = [];
    for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
      const x = flat[i]!,
        y = flat[i + 1]!,
        u = flat[j]!,
        v = flat[j + 1]!;
      if (y > lat !== v > lat) xs.push(x + ((u - x) * (lat - y)) / (v - y));
    }
    xs.sort((a, b) => a - b);
    let width = 0,
      lon = 0;
    for (let i = 1; i < xs.length; i += 2)
      if (xs[i]! - xs[i - 1]! > width) {
        width = xs[i]! - xs[i - 1]!;
        lon = xs[i]! - width / 2;
      }
    if (width && coarseLand(lon, lat)) points.push([lon, lat]);
  }
  return points;
}
const islands = world.land
  .filter(({ bbox: [w, s, e, n] }) => w > -180 && e < 180 && e - w < 25 && n - s < 25)
  .map((r) => ({ ring: r, points: probes(r) }));
function localPins(t: FrontTheatre, ring: LandRing) {
  const [w, s, e, n] = ring.bbox;
  // Allow a point on a quay to be just offshore in the simplified geometry.
  return t.places.filter((p) => {
    if (p.neutral || p.lon < w - 0.03 || p.lon > e + 0.03 || p.lat < s - 0.03 || p.lat > n + 0.03)
      return false;
    const bands = indexEdges(ring, () => [ring.flat]);
    for (const dx of [0, -0.03, 0.03])
      for (const dy of [0, -0.03, 0.03]) if (contains(bands, p.lon + dx, p.lat + dy)) return true;
    return false;
  });
}
type Fragment = { date: string; side: Side; mask: string; lon: number; lat: number; box: Box };
function detached(
  t: FrontTheatre,
  z: Zone,
  { country, paint }: ReturnType<typeof view>,
  day: number,
) {
  const results: Fragment[] = [];
  for (const { ring, points } of islands) {
    if (!near(z.bbox, ring.bbox)) continue;
    const pins = localPins(t, ring);
    const supported = new Set<Side>(pins.map((p) => (heldByA(p, day) ? 'a' : 'b')));
    for (const [lon, lat] of points) {
      if (supported.size === 2) break;
      const p = country(lon, lat);
      if (!p || (!z.paintA.includes(p) && !z.paintB.includes(p)) || (detail && !onLand(lon, lat)))
        continue;
      const active = paint(lon, lat, p);
      if (
        active.z !== z ||
        !active.side ||
        supported.has(active.side) ||
        active.color === paint(lon, lat, p, z).color
      )
        continue;
      results.push({ date: iso(day), side: active.side, mask: p.name, lon, lat, box: ring.bbox });
      supported.add(active.side);
    }
  }
  return results;
}

function report(t: FrontTheatre) {
  return {
    id: t.id,
    maritime: !t.clipToLand,
    days: 0,
    daysWithCuts: 0,
    peakKm: 0,
    peakDate: '',
    longest: new Map<string, Cut>(),
    islands: new Map<string, Fragment>(),
    holes: new Map<string, Hole & { peakDate: string }>(),
  };
}
const summaries = new Map<string, ReturnType<typeof report>>();
const days = schedule();
for (const [d, selected] of days) {
  const day = d + hour / 24,
    date = iso(d);
  const scene = territoryScene({
    ...outlines(date),
    fine: detail?.fine,
    coarse: coarse.ways,
    classes: coarse.classes,
    zones: controlAt(dayToMs(day))
      .map((c) => warZone(c.theatre, c))
      .filter((z) => z !== null),
    land: null,
    baseKey: date,
    zonesKey: date,
  });
  for (const t of selected.values()) {
    let r = summaries.get(t.id);
    if (!r) summaries.set(t.id, (r = report(t)));
    r.days++;
    const z = scene.zones.find((z) => z.id === t.id);
    if (!z) continue;
    const map = view(scene, z);
    const rim = perimeter(z);
    const holes = enclosed(rim, t);
    const edges = cuts(z, rim, map, date);
    for (const h of holes) {
      const key = h.box.map((x) => x.toFixed(6)).join(',');
      if ((r.holes.get(key)?.visibleKm ?? -1) < h.visibleKm)
        r.holes.set(key, { ...h, peakDate: date });
    }
    if (edges.length) r.daysWithCuts++;
    const km = edges.reduce((v, e) => v + e.km, 0);
    if (km > r.peakKm) {
      r.peakKm = km;
      r.peakDate = date;
    }
    for (const e of edges) {
      // Group recurring cuts by the approximate location of their midpoint,
      // retaining the longest dated example and its two precise endpoints.
      const key = [e.side, e.mask, Math.round(e.lon * 4), Math.round(e.lat * 4)].join('/');
      if ((r.longest.get(key)?.km ?? 0) < e.km) r.longest.set(key, e);
    }
    for (const f of detached(t, z, map, day)) {
      const key = f.side + '/' + f.box.join(',');
      if (!r.islands.has(key)) r.islands.set(key, f);
    }
  }
}
const campaigns = [...summaries.values()]
  .map(({ longest, islands, holes, ...r }) => ({
    ...r,
    cuts: [...longest.values()].sort((a, b) => b.km - a.km),
    islands: [...islands.values()],
    holes: [...holes.values()].sort((a, b) => b.visibleKm - a.visibleKm),
  }))
  .sort((a, b) => (b.cuts[0]?.km ?? 0) - (a.cuts[0]?.km ?? 0));
const summary = {
  stepKm: step,
  detail: !!detail,
  hourUTC: hour,
  dates: days.length,
  campaigns: campaigns.length,
  campaignDays: campaigns.reduce((sum, c) => sum + c.days, 0),
  withCuts: campaigns.filter((c) => c.cuts.length).length,
  withDetached: campaigns.filter((c) => c.islands.length).length,
  withHoles: campaigns.filter((c) => c.holes.length).length,
  holes: campaigns.flatMap((c) => c.holes).length,
  visibleHoles: campaigns.flatMap((c) => c.holes).filter((h) => h.visibleKm > 0).length,
};
if (values.json) console.log(JSON.stringify({ summary, campaigns }));
else {
  console.log(
    `${summary.campaigns} campaigns, ${summary.campaignDays} campaign-days, ${summary.withCuts} with exposed edges and ${summary.withDetached} with unsupported island samples.`,
  );
  console.log(
    `${summary.holes} enclosed gaps in ${summary.withHoles} campaigns, ${summary.visibleHoles} with a visible edge. Longest single visible edge by campaign follows.`,
  );
  for (const c of campaigns) {
    const e = c.cuts[0];
    if (!e && !c.islands.length && !c.holes.length) continue;
    const example = e
      ? `${e.km.toFixed(1)} km ${e.date} ${e.mask} ${e.lat.toFixed(4)},${e.lon.toFixed(4)}`
      : 'no cuts';
    console.log(
      `${c.id}${c.maritime ? ' (maritime)' : ''}  ${example}  ${c.daysWithCuts}/${c.days} days with cuts  ${c.islands.length} island samples  ${c.holes.filter((h) => h.visibleKm > 0).length}/${c.holes.length} visible holes`,
    );
  }
}
