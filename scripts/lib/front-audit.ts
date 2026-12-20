/** Shared CLI, calendar and map clipping for both directions of the front audits. */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { DetailLand, type DetailIndex } from '../../apps/web/src/globe/detailLand';
import { shoreSections } from '../../apps/web/src/globe/frontShore';
import {
  decodeLand,
  LandSource,
  type LandRing,
  type TileLand,
} from '../../apps/web/src/globe/land';
import {
  activeOn,
  parseOhmIndex,
  type OhmPolity,
  type OhmWays,
} from '../../apps/web/src/globe/ohm';
import { contains, indexEdges } from '../../apps/web/src/globe/ringEdges';
import {
  territoryScene,
  warZone,
  type PolityShape,
  type TerritoryScene,
} from '../../apps/web/src/globe/territory';
import { visibleFronts } from '../../apps/web/src/globe/visibleFronts';
import {
  FRONT_THEATRES,
  OCCUPATIONS,
  controlAt,
  isLand,
  reconstructedFrontlines,
} from '../../packages/shared/src/data/fronts/index';
import { dayNumber, dayToMs } from '../../packages/shared/src/fronts';
import type { Frontline } from '../../packages/shared/src/schemas';

const read = async (file: string) =>
  JSON.parse(
    await readFile(
      new URL('../../apps/web/public/data/' + file + '.json', import.meta.url),
      'utf8',
    ),
  );

export type Zone = TerritoryScene['zones'][number];
export type Point = [number, number, ...number[]];

// controlAreas splits each mixed triangle into a triangle and a quadrilateral.
// The final two quad vertices are exactly the shared edge, even on days when
// there is no raw stroke to check.
export function* interfaces(z: Zone) {
  for (const polys of [z.a, z.b])
    for (const q of polys) if (q.length === 4) yield [q[2]!, q[3]!] as const;
}

async function detailedMap(index: ReturnType<typeof parseOhmIndex>) {
  const fine = new Map<number, number[]>();
  for (const tile of index.tiles) {
    const { ways } = (await read('ohm/ways-' + tile)) as { ways: Record<string, number[]> };
    for (const [k, v] of Object.entries(ways)) fine.set(Number(k), v);
  }
  const cells = (await read('land-detail/cells')) as DetailIndex;
  const size = 180 / 2 ** cells.sublevel,
    cols = 360 / size;
  const factor = 2 ** (cells.sublevel - cells.level);
  const campaignIds = new Set(FRONT_THEATRES.filter((t) => t.clipToLand).map((t) => t.id));
  // The web app falls back on a failed fetch. The audit should surface
  // missing files instead of silently substituting coarser geometry.
  let failure: unknown;
  const required = async <T>(pending: Promise<T>) => {
    try {
      return await pending;
    } catch (error) {
      failure = error;
      throw error;
    }
  };
  const source = new LandSource(
    decodeLand(await read('land/low')),
    await read('land/cells'),
    (name) => required(read('land/' + name)),
    new DetailLand(cells, (name) =>
      required(
        readFile(
          new URL('../../apps/web/public/data/land-detail/' + name + '.bin', import.meta.url),
        ).then((bytes) => gunzipSync(bytes)),
      ),
    ),
  );
  const tiles = new Map<number, TileLand>();
  const groups = new Map<number, Set<number>>();
  const lookup = (i: number, j: number) => {
    const tile = tiles.get(j * cols + i);
    if (!tile) throw Error('Missing detailed coastline cell ' + i + ',' + j);
    return tile;
  };
  const bands = (rings: LandRing[]) => indexEdges(rings, () => rings.map((r) => r.flat), 256);
  const onLand = (x: number, y: number) => {
    const tile = lookup(Math.floor((x + 180) / size), Math.floor((y + 90) / size));
    if (typeof tile === 'string') return tile === 'land';
    return contains(bands(tile.land), x, y) && !contains(bands(tile.lakes), x, y);
  };

  // shoreSections is synchronous. Prefetch just the cells an edge can cross,
  // including both cells around a corner. DetailLand bounds its compressed
  // groups. Keep a second LRU for the decoded cells across consecutive days.
  async function prepare(zones: Zone[]) {
    const wanted = new Set<number>();
    for (const z of zones) {
      if (!campaignIds.has(z.id)) continue;
      for (const [[x, y], [u, v]] of interfaces(z)) {
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y)) / size));
        let a = Math.floor((x + 180) / size),
          b = Math.floor((y + 90) / size);
        for (let k = 1; k <= n; k++) {
          const c = Math.floor((x + 180 + ((u - x) * k) / n) / size);
          const d = Math.floor((y + 90 + ((v - y) * k) / n) / size);
          for (let i = Math.min(a, c); i <= Math.max(a, c); i++)
            for (let j = Math.min(b, d); j <= Math.max(b, d); j++)
              wanted.add(j * cols + (((i % cols) + cols) % cols));
          a = c;
          b = d;
        }
      }
    }
    const keep = new Set<number>();
    const loads: Promise<void>[] = [];
    for (const id of wanted) {
      const i = id % cols,
        j = Math.floor(id / cols);
      const key = Math.floor(j / factor) * cells.cols + Math.floor(i / factor);
      let group = groups.get(key);
      if (!group) group = new Set();
      if (!keep.has(key)) {
        keep.add(key);
        groups.delete(key);
        groups.set(key, group);
      }
      if (tiles.has(id)) continue;
      group.add(id);
      const land = source.forTile(i * size - 180, j * size - 90, cells.sublevel);
      loads.push(
        Promise.resolve(land).then((tile) => {
          tiles.set(id, tile);
        }),
      );
    }
    for (const [key, group] of groups) {
      if (groups.size <= 64 || keep.has(key)) break;
      for (const id of group) tiles.delete(id);
      groups.delete(key);
    }
    await Promise.all(loads);
    if (failure) throw failure;
  }
  return { fine, prepare, onLand, shore: shoreSections(size, lookup) };
}

export const wrap = (x: number) => x - 360 * Math.floor((x + 180) / 360);
export const band = (v: number) => Math.floor(v * 4);
const rows = new WeakMap<object, Map<number, number[]>>();

// Only segments crossing this latitude affect containment. Cache
// the unchanging country rings across dates and the control polygons per day.
export function inside(shape: Pick<PolityShape, 'rings'> | Zone['a'], x: number, y: number) {
  let bands = rows.get(shape);
  if (!bands) {
    bands = new Map();
    const rings = Array.isArray(shape) ? shape.map((p) => p.flat()) : shape.rings;
    for (const r of rings)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const a = r[j]!,
          b = r[j + 1]!,
          u = r[i]!,
          v = r[i + 1]!;
        if (b === v) continue;
        for (let k = band(Math.min(b, v)); k <= band(Math.max(b, v)); k++) {
          let l = bands.get(k);
          if (!l) bands.set(k, (l = []));
          l.push(a, b, u, v);
        }
      }
    rows.set(shape, bands);
  }
  const row = bands.get(band(y));
  if (!row) return false;
  let winding = 0;
  for (let i = 0; i < row.length; i += 4) {
    const a = row[i]!,
      b = row[i + 1]!,
      c = row[i + 2]!,
      d = row[i + 3]!;
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) winding += d > b ? 1 : -1;
  }
  // paintZones uses the nonzero fill rule. Country and land paths use even-odd.
  return Array.isArray(shape) ? winding !== 0 : winding % 2 !== 0;
}

export function parts(lines: Frontline[], id: string): Point[][] {
  const g = lines.find((f) => f.id === 'front-' + id)?.geometry;
  return !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.coordinates;
}

/** Coverage looks for missing strokes on land. The forward audit also
 * checks maritime strokes and defaults to the midpoint of every day. */
export async function frontAudit(mode: 'coverage' | 'strokes') {
  const landOnly = mode === 'coverage';
  const { values } = parseArgs({
    options: {
      changes: { type: 'boolean' },
      daily: { type: 'boolean' },
      date: { type: 'string' },
      theatre: { type: 'string' },
      hour: { type: 'string', default: landOnly ? '0' : '12' },
      'step-km': { type: 'string', default: '3' },
      'web-land': { type: 'boolean' },
      detail: { type: 'boolean' },
      json: { type: 'boolean' },
    },
  });
  const hour = Number(values.hour),
    spacing = Number(values['step-km']);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23)
    throw Error('--hour must be an integer from 0 to 23 UTC');
  if (!(spacing >= 0.001 && spacing <= 3)) throw Error('--step-km must be between 0.001 and 3');
  if ([values.changes, values.daily, values.date !== undefined].filter(Boolean).length > 1)
    throw Error('Choose one of --changes, --daily or --date YYYY-MM-DD');
  if (values.detail && values['web-land']) throw Error('Choose either --web-land or --detail');
  const pattern = new RegExp(values.theatre ?? '.', 'i');
  const campaigns = FRONT_THEATRES.filter((t) => (!landOnly || t.clipToLand) && pattern.test(t.id));
  if (!campaigns.length)
    throw Error(landOnly ? 'No matching land campaigns' : 'No matching campaigns');
  const ids = new Set(campaigns.map((t) => t.id));
  const index = parseOhmIndex(await read('ohm/polities'));
  const coarse = (await read('ohm/ways-coarse')) as OhmWays;
  const detail = values.detail ? await detailedMap(index) : null;
  const web = values['web-land'] ? decodeLand(await read('land/low')) : null;
  const map = detail ?? (web ? { shore: shoreSections(180, () => web) } : {});
  const coast = { rings: web?.land.map((r) => r.flat) ?? [] };
  const lakes = { rings: web?.lakes.map((r) => r.flat) ?? [] };
  const onLand =
    detail?.onLand ??
    (web ? (x: number, y: number) => inside(coast, x, y) && !inside(lakes, x, y) : isLand);
  const dayOf = (iso: string) => dayNumber(Date.parse(iso));
  const iso = (day: number) => new Date(dayToMs(day)).toISOString().slice(0, 10);

  function dates() {
    if (values.date !== undefined) {
      const d = dayOf(values.date);
      if (!Number.isInteger(d) || iso(d) !== values.date) throw Error('Expected --date YYYY-MM-DD');
      if (!campaigns.some((t) => t.start <= d && d <= t.end))
        throw Error('No matching campaign on ' + values.date);
      return [d];
    }
    const days = new Set<number>();
    if (values.daily || (!landOnly && !values.changes)) {
      for (const t of campaigns) for (let d = t.start; d <= t.end; d++) days.add(d);
    } else {
      // An overlap, occupation or country succession can change the visible
      // front even when this particular campaign has no local transfer.
      const add = (d: number) => {
        if (campaigns.some((t) => t.start <= d && d <= t.end)) days.add(d);
      };
      for (const t of FRONT_THEATRES) {
        add(t.start);
        add(t.end);
        add(t.end + 1);
        for (const p of t.places)
          for (const d of p.held.flat()) if (d >= t.start && d <= t.end) add(d);
      }
      for (const p of [...index.polities, ...index.carried]) {
        add(dayOf(p.start));
        if (p.end) add(dayOf(p.end));
      }
      for (const o of OCCUPATIONS) {
        add(dayOf(o.from));
        add(dayOf(o.to));
      }
    }
    return [...days].sort((a, b) => a - b);
  }

  // The map caches rings and their edge indexes by outline identity. Avoid
  // retaining precise polygons for every historical version of every country
  // through the entire audit. Reuse each outline only while it is active.
  let activeCopies = new Map<OhmPolity, OhmPolity>();
  function outlines(date: string) {
    const active = activeOn(index.polities, date);
    const carried = activeOn(index.carried, date);
    if (!detail) return { active, carried };
    const next = new Map<OhmPolity, OhmPolity>();
    const copy = (p: OhmPolity) => {
      const item = activeCopies.get(p) ?? { ...p };
      next.set(p, item);
      return item;
    };
    const current = { active: active.map(copy), carried: carried.map(copy) };
    activeCopies = next;
    return current;
  }

  const days = dates();

  async function* frames() {
    for (const day of days) {
      const ms = dayToMs(day) + hour * 3_600_000,
        date = iso(day);
      const scene = territoryScene({
        ...outlines(date),
        coarse: coarse.ways,
        fine: detail?.fine,
        classes: coarse.classes,
        zones: controlAt(ms)
          .map((c) => warZone(c.theatre, c))
          .filter((z) => z !== null),
        land: null,
        baseKey: date,
        zonesKey: date,
      });
      if (detail) await detail.prepare(scene.zones);
      const raw = reconstructedFrontlines(ms, undefined, map);
      // The full scene is still needed for occlusion. Only clip strokes being
      // measured, since another front's paint is already in scene.zones.
      const shown = visibleFronts(
        raw.filter((f) => ids.has(f.id.slice('front-'.length))),
        scene,
      );

      yield { day, date, scene, raw, shown };
    }
  }
  return {
    days,
    frames,
    ids,
    campaigns,
    json: values.json,
    hour,
    spacing,
    onLand,
    land: detail ? 'detail' : web ? 'web' : 'front',
  };
}
