/**
 * Compare the painted interface between the two sides of each land campaign
 * with the actual stroke geometry produced by the web map. The test uses the
 * coarse OHM polygons and the front generator's land mask. Use --web-land
 * to check the web map's coarse OSM clipping at distant zoom levels.
 * --detail loads the precise OHM ways and the close-up OSM coast and lake
 * cells intersected by each day's fronts.
 * Lengths estimate the shared edges of mixed control triangles
 * on each date. They exclude isolated occupation boundaries and sea fronts.
 * --theatre filters IDs with a case-insensitive regular expression.
 *
 *   pnpm exec tsx scripts/audit-front-coverage.ts --changes
 *   pnpm exec tsx scripts/audit-front-coverage.ts --daily --theatre ww2-norway
 *   pnpm exec tsx scripts/audit-front-coverage.ts --date 1940-05-06 --step-km 1
 *   pnpm exec tsx scripts/audit-front-coverage.ts --hour 12 --web-land --json
 *   pnpm exec tsx scripts/audit-front-coverage.ts --changes --detail
 */
import { contains, indexEdges } from '../apps/web/src/globe/ringEdges';
import type { PolityShape, TerritoryScene } from '../apps/web/src/globe/territory';
import type { Frontline } from '../packages/shared/src/schemas';
import {
  band,
  frontAudit,
  inside,
  interfaces,
  parts,
  wrap,
  type Point,
  type Zone,
} from './lib/front-audit';

const {
  days,
  frames,
  ids,
  campaigns: landCampaigns,
  json,
  hour,
  spacing,
  onLand,
  land,
} = await frontAudit('coverage');

function covers(shape: PolityShape, x: number, y: number) {
  const [w, s, e, n] = shape.bbox;
  if (y < s || y > n) return false;
  for (let u = x + Math.ceil((w - x) / 360) * 360; u <= e; u += 360) {
    // Share the precise edge cache with visibleFronts for large countries.
    if (
      shape.fine
        ? contains(
            indexEdges(shape, () => shape.fine!.rings),
            u,
            y,
          )
        : inside(shape, u, y)
    )
      return true;
  }
  return false;
}

// paintPolities strokes the coasts first. Only the small uncatalogued
// headlands and islets outside every ring can still show that paint.
const reaches = new WeakMap<PolityShape, ReturnType<typeof onLines>>();
function coastal(p: PolityShape, x: number, y: number) {
  const lines = p.fine?.coast ?? p.coast;
  if (!lines.length || !p.reach) return false;
  const [w, s, e, n] = p.bbox;
  const r = p.reach;
  if (y < s - r || y > n + r || x + 360 * Math.ceil((w - r - x) / 360) > e + r) return false;
  let test = reaches.get(p);
  if (!test) {
    test = onLines(
      lines.map((flat) => {
        const points: Point[] = [];
        for (let i = 0; i < flat.length; i += 2) points.push([flat[i]!, flat[i + 1]!]);
        return points;
      }),
      r,
    );
    reaches.set(p, test);
  }
  return test(x, y);
}

function visibleChange(scene: TerritoryScene, zone: Zone) {
  const [w, s, e, n] = zone.bbox;
  const nearby = (item: Zone | PolityShape) => {
    const [a, b, c, d] = item.bbox;
    const r = 'reach' in item ? item.reach : 0;
    return s <= d + r && b <= n + r && Math.ceil((w - c - r) / 360) * 360 <= e - a + r;
  };
  const shapes = scene.polities.filter(nearby).reverse();
  const zones = scene.zones.filter(nearby);
  return (x: number, y: number) => {
    const p =
      shapes.find((shape) => covers(shape, x, y)) ?? shapes.find((shape) => coastal(shape, x, y));
    if (!p || (!zone.paintA.includes(p) && !zone.paintB.includes(p))) return;
    // Both sides have the same background at an interior edge. Earlier
    // occupations change that background. A later occupation hides both.
    let background = p.color;
    let later = false;
    for (const z of zones) {
      if (z === zone) {
        later = true;
        continue;
      }
      const [west, south, east, north] = z.bbox;
      if (y < south || y > north) continue;
      const u = x + Math.ceil((west - x) / 360) * 360;
      if (u > east) continue;
      const color =
        z.paintB.includes(p) && inside(z.b, u, y)
          ? z.colorB
          : z.paintA.includes(p) && inside(z.a, u, y)
            ? z.colorA
            : undefined;
      if (color === undefined) continue;
      if (later) return;
      background = color;
    }
    const a = zone.paintA.includes(p) ? zone.colorA : background;
    const b = zone.paintB.includes(p) ? zone.colorB : background;
    if (a !== b) return p.name;
  };
}

// Index by quarter-degree cells. The rendered stroke may have been
// subdivided or reversed, so compare points to segments, not vertices.
function onLines(lines: Point[][], radius = 0) {
  const grid = new Map<number, number[]>();
  const tolerance = radius || 1e-7;
  const cell = (i: number, j: number) => (((i % 1440) + 1440) % 1440) * 10000 + j;
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1]!,
        [u, v] = line[i]!,
        dx = wrap(u - x),
        dy = v - y;
      if (!dx && !dy) continue;
      for (let j = band(Math.min(y, v) - tolerance); j <= band(Math.max(y, v) + tolerance); j++)
        for (
          let k = band(Math.min(x, x + dx) - tolerance);
          k <= band(Math.max(x, x + dx) + tolerance);
          k++
        ) {
          const key = cell(k, j);
          let row = grid.get(key);
          if (!row) grid.set(key, (row = []));
          // The coastal underpaint uses butt caps and round joins.
          row.push(
            x,
            y,
            dx,
            dy,
            radius && i === 1 ? 1 : 0,
            radius && i === line.length - 1 ? 1 : 0,
          );
        }
    }
  return (x: number, y: number) => {
    const row = grid.get(cell(band(x), band(y)));
    if (!row) return false;
    for (let i = 0; i < row.length; i += 6) {
      const a = row[i + 2]!,
        b = row[i + 3]!,
        dy = y - row[i + 1]!,
        dx = wrap(x - row[i]!);
      const projection = (dx * a + dy * b) / (a * a + b * b);
      if ((projection < 0 && row[i + 4]) || (projection > 1 && row[i + 5])) continue;
      const t = Math.min(1, Math.max(0, projection));
      if ((dx - a * t) ** 2 + (dy - b * t) ** 2 <= tolerance ** 2) return true;
    }
    return false;
  };
}

function check(scene: TerritoryScene, z: Zone, date: string, raw: Frontline[], shown: Frontline[]) {
  const source = parts(raw, z.id),
    visible = onLines(parts(shown, z.id));
  const change = visibleChange(scene, z);
  let original: ReturnType<typeof onLines> | undefined;
  let paintedKm = 0,
    missingKm = 0;
  type Gap = { mask: string; lon: number; lat: number; km: number; reason: string };
  const gaps: Gap[] = [];
  for (const [[x, y], [u, v]] of interfaces(z)) {
    const dx = u - x,
      dy = v - y;
    const km = 111.2 * Math.hypot(dx * Math.cos(((y + v) * Math.PI) / 360), dy);
    const count = Math.ceil(km / spacing);
    let gap: Gap | undefined;
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count,
        lon = wrap(x + dx * t),
        lat = y + dy * t;
      const mask = onLand(lon, lat) ? change(lon, lat) : undefined;
      if (mask) paintedKm += km / count;
      if (!mask || visible(lon, lat)) {
        gap = undefined;
        continue;
      }
      missingKm += km / count;
      original ??= onLines(source);
      const reason = !source.length
        ? 'no raw front'
        : original(lon, lat)
          ? 'clipped'
          : 'absent from stroke geometry';
      if (!gap || gap.reason !== reason || gap.mask !== mask)
        gaps.push((gap = { mask, lat, lon, km: 0, reason }));
      gap.km += km / count;
    }
  }
  return { id: z.id, date, paintedKm, missingKm, gaps: gaps.sort((a, b) => b.km - a.km) };
}

const results: ReturnType<typeof check>[] = [];
for await (const { date, scene, raw, shown } of frames()) {
  for (const zone of scene.zones)
    if (ids.has(zone.id)) results.push(check(scene, zone, date, raw, shown));
}
const missing = results.filter((r) => r.missingKm > 0).sort((a, b) => b.missingKm - a.missingKm);
const summary = {
  hourUTC: hour,
  stepKm: spacing,
  land,
  dates: days.length,
  campaigns: new Set(results.map((r) => r.id)).size,
  campaignDays: results.length,
  withGaps: missing.length,
  paintedKmDays: results.reduce((n, r) => n + r.paintedKm, 0),
  missingKmDays: missing.reduce((n, r) => n + r.missingKm, 0),
};
if (json) {
  const campaigns = landCampaigns.flatMap(({ id }) => {
    const checked = results.filter((r) => r.id === id);
    return checked.length
      ? [
          {
            id,
            campaignDays: checked.length,
            paintedKmDays: checked.reduce((n, r) => n + r.paintedKm, 0),
            missingKmDays: checked.reduce((n, r) => n + r.missingKm, 0),
          },
        ]
      : [];
  });
  console.log(JSON.stringify({ summary, campaigns, missing }));
} else {
  console.log(
    `${summary.campaigns} campaigns, ${days.length} sampled dates at ${hour}:00 UTC, ${spacing} km step, ${summary.land} land mask, ${missing.length}/${results.length} campaign-days with visible gaps.`,
  );
  console.log(
    `${summary.missingKmDays.toFixed(1)} of ${summary.paintedKmDays.toFixed(1)} cumulative interface km without a stroke.`,
  );
  if (missing.length) console.log('Worst date per affected campaign');
  const reported = new Set<string>();
  for (const r of missing) {
    if (reported.has(r.id)) continue;
    reported.add(r.id);
    const g = r.gaps[0]!;
    console.log(
      `${r.id} ${r.date}  ${r.missingKm.toFixed(1)}/${r.paintedKm.toFixed(1)} km missing  ${g.mask} ${g.lat.toFixed(4)},${g.lon.toFixed(4)}  ${g.reason}`,
    );
  }
}
