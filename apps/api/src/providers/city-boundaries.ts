/**
 * Cities of the world and their limits, from OpenStreetMap through Nominatim (its search with
 * polygon_geojson): where a city is, and — when the assistant marks it — its administrative
 * boundary.
 *
 * Only a verified boundary is given out. Verified means OpenStreetMap itself maps this very
 * city as an area:
 *  - the search result that is the city — a settlement (by its own place tag, by the place its
 *    boundary relation is linked to, or at least by its rank among boundaries), carrying the
 *    city's name, at the city's place when that is known — is a relation or way with polygon
 *    geometry; or
 *  - the city is a point there, and an area in the results is the same Wikidata item, or is a
 *    settlement-level unit named for the city whose outline holds that point (Stockholm
 *    Municipality round the point Stockholm).
 * A county, state or region that shares the name (Timbuktu Region, New York State, Lyon County)
 * is not the city, and a city mapped only as a point (Timbuktu, Nuuk) has no boundary: the
 * globe shows a pin. Nothing is guessed from a bounding box or a namesake.
 *
 * THE PUBLIC SERVER'S USAGE POLICY — https://operations.osmfoundation.org/policies/nominatim/ —
 * applies whenever NOMINATIM_BASE_URL is nominatim.openstreetmap.org (the default):
 *  - at most one request a second for the whole application, and no heavy use;
 *  - a User-Agent that identifies the application (NOMINATIM_USER_AGENT);
 *  - results cached; no bulk, systematic or auto-complete use; no personal data in queries;
 *  - attribution shown (© OpenStreetMap contributors; data under ODbL);
 *  - the service can be switched off or to another server without a new release;
 *  - and, for code written with an AI assistant as this was: the public server may be used
 *    only after the application's developer has made a deliberate, informed decision to.
 * So this is OFF unless CITY_BOUNDARIES_ENABLED=true says the developer has decided. Requests
 * then leave at least 1.1 s apart, within a small budget (a burst, then four a
 * minute); every answer is kept (a city for a week, and served stale if a refresh fails; "no
 * such city" for a day; a failure for a few minutes); and when the server refuses (429, 403,
 * 5xx) everything pauses, longer each time. One process keeps these limits; several (Worker
 * isolates) each keep their own — a busy deployment should point NOMINATIM_BASE_URL at its own
 * Nominatim or a provider's.
 *
 * Data © OpenStreetMap contributors, ODbL 1.0 (PROVIDERS.md, CONTENT_LICENSING.md).
 */
import { z } from 'zod';
import {
  CITY_KINDS,
  MAX_CITY_BOUNDARY_POINTS,
  haversineKm,
  normalizePlaceName,
  simplifyLine,
  simplifyRing,
  type City,
  type CityKind,
  type CityLookup,
  type LonLat,
} from '@worldlens/shared';
import { TtlCache } from '../lib/cache';
import type { FetchLike } from '../lib/http';
import type { ProviderHealth } from './health';

export interface CityQuery {
  /** "Lyon" — or "Springfield, Illinois": what follows the comma says which one. */
  name: string;
  /** Where the city is, when already known (the bundled place names): the result must be there. */
  at?: { lat: number; lon: number };
  /** ISO 3166-1 alpha-2 code to search within (only one OpenStreetMap itself gave). */
  countryCode?: string;
}

const ResultSchema = z.object({
  osm_type: z.string().optional(),
  // A number from the public server; a string from older and compatible ones.
  osm_id: z.coerce.number().optional(),
  lat: z.string(),
  lon: z.string(),
  category: z.string().optional(),
  type: z.string().optional(),
  addresstype: z.string().optional(),
  name: z.string().optional(),
  display_name: z.string().optional(),
  /** south, north, west, east */
  boundingbox: z.array(z.string()).length(4).optional(),
  geojson: z.object({ type: z.string(), coordinates: z.unknown() }).optional(),
  extratags: z.record(z.string(), z.string()).nullish(),
  namedetails: z.record(z.string(), z.string()).nullish(),
  address: z.record(z.string(), z.string()).nullish(),
});
export type NominatimResult = z.infer<typeof ResultSchema>;

type Point = { lat: number; lon: number };
type Ring = LonLat[];

/* ------------------------------------------------------------------ names */

/** A result's names: its own, and (with "_place_") those of the place it is linked to. */
const NAME_KEYS =
  /^(?:_place_)?(?:name|int_name|official_name|short_name|alt_name|loc_name|nat_name)(?::|$)/;
const FORMER_NAME_KEYS = /^(?:_place_)?old_name(?::|$)/;

/** Short forms maps and lists use, written out: "St. Petersburg" is Saint Petersburg. */
const WRITTEN_OUT: Record<string, string> = { st: 'saint', ste: 'sainte', ft: 'fort', mt: 'mount' };

const otherScript = (s: string) =>
  [...s].some(
    // The ʻokina of "Nukuʻalofa" is a letter too, but of no script of its own: Latin still.
    (ch) =>
      /\p{L}/u.test(ch) && !/[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(ch),
  );

/**
 * A name as it is compared: "São Paulo" → "sao paulo", "Ft. Worth" → "fort worth". A name with
 * letters of another script ("Москва", "東京", "Арзамас-16") is compared in that script, whole.
 */
export function norm(s: string): string {
  if (otherScript(s))
    return s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s\p{P}\p{S}]+/gu, ' ')
      .trim();
  return normalizePlaceName(s)
    .split(' ')
    .map((word) => WRITTEN_OUT[word] ?? word)
    .join(' ');
}

/**
 * Every name a result goes by (in any language), as compared. A former name ("Rangoon") is one
 * only where asked for: it names the city that is known to be there, never a search by name.
 */
function namesOf(r: NominatimResult, former = false): Set<string> {
  const out = new Set<string>();
  const add = (s: string | undefined) => {
    for (const part of (s ?? '').split(';')) {
      const n = norm(part);
      if (n) out.add(n);
    }
  };
  add(r.name);
  for (const [key, value] of Object.entries(r.namedetails ?? {}))
    if (NAME_KEYS.test(key) || (former && FORMER_NAME_KEYS.test(key))) add(value);
  return out;
}

/** The names a result is known by first (shown on maps): its name, and its English one. */
function mainNames(r: NominatimResult): string[] {
  const d = r.namedetails ?? {};
  return [r.name, d.name, d['name:en'], d._place_name, d['_place_name:en']]
    .map((n) => norm(n ?? ''))
    .filter(Boolean);
}

/** `whole` has `part` in it as whole words: "special capital region of jakarta" has "jakarta". */
const hasWords = (whole: string, part: string) => ` ${whole} `.includes(` ${part} `);

/* ------------------------------------------------------------------ what a result is */

const isKind = (v: string | undefined): v is CityKind =>
  (CITY_KINDS as readonly string[]).includes(v ?? '');

/**
 * Strong evidence that a result is a settlement itself: mapped as a place of that kind, tagged
 * as one, or the boundary a place of that kind is linked to (Tokyo Metropolis is a "province"
 * linked to the city of Tokyo).
 */
function taggedKind(r: NominatimResult): CityKind | null {
  if (r.category === 'place' && isKind(r.type)) return r.type;
  const own = r.extratags?.place;
  if (isKind(own)) return own;
  const linked = r.extratags?.linked_place;
  return isKind(linked) ? linked : null;
}

/**
 * The kind of settlement a result is, if it is one. Without a tag that says so (taggedKind),
 * Nominatim's "addresstype" still tells a boundary of city or municipality rank from a county,
 * state or region — weaker evidence, used only when nothing stronger is at the same place.
 */
export function settlementKind(r: NominatimResult): CityKind | null {
  return taggedKind(r) ?? (isKind(r.addresstype) ? r.addresstype : null);
}
export const isSettlement = (r: NominatimResult) => settlementKind(r) !== null;

const hasArea = (r: NominatimResult) =>
  (r.osm_type === 'relation' || r.osm_type === 'way') &&
  (r.geojson?.type === 'Polygon' || r.geojson?.type === 'MultiPolygon');

const osmRef = (r: NominatimResult) => `${r.osm_type ?? 'node'}/${r.osm_id ?? 0}`;
const wikidataOf = (r: NominatimResult) => r.extratags?.wikidata ?? null;
const pointOf = (r: NominatimResult): Point => ({ lat: Number(r.lat), lon: Number(r.lon) });

/* ------------------------------------------------------------------ where a result is */

const isRing = (v: unknown): v is Ring =>
  Array.isArray(v) &&
  v.length >= 4 &&
  v.every(
    (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]),
  );

/** The polygons of a GeoJSON Polygon or MultiPolygon: each a list of rings, the outer first. */
function polygonsOf(geojson: NominatimResult['geojson']): Ring[][] {
  if (!geojson || !Array.isArray(geojson.coordinates)) return [];
  const polys: unknown[] =
    geojson.type === 'Polygon'
      ? [geojson.coordinates]
      : geojson.type === 'MultiPolygon'
        ? geojson.coordinates
        : [];
  return polys
    .map((poly) => (Array.isArray(poly) ? poly.filter(isRing) : []))
    .filter((poly) => poly.length > 0 && isRing(poly[0]));
}

const outerCache = new WeakMap<object, Ring[]>();
/** A result's outlines: the outer ring of each of its parts. */
function outlines(r: NominatimResult): Ring[] {
  if (!r.geojson) return [];
  let rings = outerCache.get(r.geojson);
  if (!rings) {
    rings = polygonsOf(r.geojson).map((poly) => poly[0]!);
    outerCache.set(r.geojson, rings);
  }
  return rings;
}

/** Even–odd rule; rings are closed. */
function ringContains(ring: Ring, lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * A city's limits hold this point: inside one of its outlines (a line left open where limits
 * far out at sea were dropped counts as closed straight across).
 */
export function limitsHold(lines: LonLat[][], lat: number, lon: number): boolean {
  // Open lines are the pieces of one outline cut at sea, in order: joined, each cut is closed
  // straight across (closed one by one, the city's middle would be in none of them).
  const open = lines.filter((line) => !isClosed(line));
  const rings = [...lines.filter(isClosed), ...(open.length > 0 ? [open.flat()] : [])];
  return rings.some((ring) => ring.length >= 3 && ringContains(ring, lon, lat));
}

/** The point is inside the result's own outline. */
const holds = (r: NominatimResult, at: Point) =>
  hasArea(r) && outlines(r).some((ring) => ringContains(ring, at.lon, at.lat));

/** How far a city's known place may lie from a result's own point, or outside its box. */
const NEAR_KM = 25;
const BOX_MARGIN_DEG = 0.03;

function inBox(r: NominatimResult, at: Point): boolean {
  if (!r.boundingbox) return false;
  const [south, north, west, east] = r.boundingbox.map(Number) as [number, number, number, number];
  const inLat = at.lat >= south - BOX_MARGIN_DEG && at.lat <= north + BOX_MARGIN_DEG;
  // A box across the date line has its west beyond its east.
  const inLon =
    west <= east
      ? at.lon >= west - BOX_MARGIN_DEG && at.lon <= east + BOX_MARGIN_DEG
      : at.lon >= west - BOX_MARGIN_DEG || at.lon <= east + BOX_MARGIN_DEG;
  return inLat && inLon;
}

/** How well a known place fits a result: 0 inside its outline, 1 at it (its box, or near its point). */
function fit(r: NominatimResult, at: Point): 0 | 1 | null {
  if (hasArea(r)) return holds(r, at) ? 0 : inBox(r, at) ? 1 : null;
  const p = pointOf(r);
  return haversineKm(at.lat, at.lon, p.lat, p.lon) <= NEAR_KM ? 1 : null;
}

/** Two results are one spot: the point of one is at the other. */
const sameSpot = (a: NominatimResult, b: NominatimResult) =>
  fit(a, pointOf(b)) !== null || fit(b, pointOf(a)) !== null;

/** The longest way across a result's box, km. */
function boxSpanKm(r: NominatimResult): number {
  if (!r.boundingbox) return Infinity;
  const [south, north, west, east] = r.boundingbox.map(Number) as [number, number, number, number];
  return haversineKm(south, west, north, east);
}

/* ------------------------------------------------------------------ choosing */

/** A country no bigger than this is a city-state: its limits are the city's (Monaco, Vatican City). */
const CITY_STATE_KM = 40;

/** What follows the comma ("Illinois", "IL", "D.C.") is said of this result too. */
function saidOf(r: NominatimResult, qualifier: string): boolean {
  const values = [...(r.display_name ?? '').split(','), ...Object.values(r.address ?? {})]
    .map(norm)
    .filter(Boolean);
  const words = new Set(values.flatMap((v) => v.split(' ')));
  const squeezed = new Set(values.map((v) => v.replace(/ /g, '')));
  return qualifier
    .split(',')
    .map(norm)
    .filter(Boolean)
    .every((part) => {
      const tight = part.replace(/ /g, '');
      return values.some((v) => hasWords(v, part)) || words.has(tight) || squeezed.has(tight);
    });
}

/** In order: `a` before `b` when it scores lower on the first test that tells them apart. */
function best<T>(items: T[], ...scores: Array<(item: T) => number>): T | undefined {
  return [...items].sort((a, b) => {
    for (const score of scores) {
      const d = score(a) - score(b);
      if (d !== 0) return d;
    }
    return 0;
  })[0];
}

export interface Chosen {
  place: NominatimResult;
  area: NominatimResult | null;
  kind: CityKind;
}

/**
 * The result that is the city asked for, and the result that is its area (often the same one).
 *
 * With the city's place known (`want.at`), the city is a settlement there that goes by the
 * name — a former name counts too (Yangon is where Rangoon is), and so does a name it only
 * contains as a word ("Special Capital Region of Jakarta" is Jakarta); of several, the one
 * whose own outline holds the place, then one tagged a settlement before one that only ranks
 * as one.
 *
 * By name alone, only current, exact names count ("York" never becomes New York), and the
 * name must first of all mean this city: when the most important thing of that name is not a
 * settlement — a district of another city (Manhattan), a state, a country — a namesake
 * elsewhere is not what was asked for, and there is no answer. `qualifier`: what followed the
 * comma ("Springfield, Illinois") must be said of the result as well.
 */
export function chooseCity(
  results: NominatimResult[],
  want: CityQuery,
  qualifier = '',
): Chosen | null {
  const q = norm(want.name);
  if (!q) return null;
  const at = want.at;
  const exact = (r: NominatimResult) => namesOf(r, !!at).has(q);
  const within = (r: NominatimResult) => mainNames(r).some((n) => hasWords(n, q));
  const order = (r: NominatimResult) => results.indexOf(r);
  const weak = (r: NominatimResult) => (taggedKind(r) ? 0 : 1);

  let place: NominatimResult | undefined;
  if (at) {
    const there = results.filter((r) => isSettlement(r) && fit(r, at) !== null);
    const named = (r: NominatimResult) => (exact(r) ? 0 : within(r) ? 1 : 2);
    place = best(
      there.filter((r) => named(r) < 2),
      named,
      (r) => fit(r, at)!,
      weak,
      order,
    );
    // A city-state: no city inside it, the country is the city.
    place ??= results.find(
      (r) =>
        r.addresstype === 'country' && exact(r) && holds(r, at) && boxSpanKm(r) <= CITY_STATE_KM,
    );
  } else {
    const said = (r: NominatimResult) => !qualifier || saidOf(r, qualifier);
    const first = results.find((r) => exact(r) && said(r));
    if (!first) return null;
    const cities = results.filter((r) => isSettlement(r) && exact(r) && said(r));
    if (isSettlement(first))
      // The same city may come twice: as its boundary by rank, and as the place itself.
      place = best(
        cities.filter((r) => r === first || sameSpot(r, first)),
        weak,
        order,
      );
    else
      place =
        best(
          cities.filter((r) => sameSpot(r, first)),
          weak,
          order,
        ) ??
        (first.addresstype === 'country' && hasArea(first) && boxSpanKm(first) <= CITY_STATE_KM
          ? first
          : undefined);
  }
  if (!place) return null;
  const kind = settlementKind(place) ?? 'city';
  if (hasArea(place)) return { place, area: place, kind };

  // The city is a point. Its area: the same Wikidata item at that point — or a unit of
  // settlement level named for the city whose own outline holds the point; the smallest such.
  const point = pointOf(place);
  const item = wikidataOf(place);
  const cityNames = mainNames(place);
  const namedFor = (r: NominatimResult) =>
    mainNames(r).some((n) => cityNames.some((c) => hasWords(n, c)));
  const area =
    (item
      ? results.find(
          (r) => r !== place && hasArea(r) && wikidataOf(r) === item && fit(r, point) !== null,
        )
      : undefined) ??
    best(
      results.filter(
        (r) => r !== place && hasArea(r) && isSettlement(r) && namedFor(r) && holds(r, point),
      ),
      boxSpanKm,
      order,
    );
  return { place, area: area ?? null, kind };
}

/* ------------------------------------------------------------------ limits */

function ringBox(ring: Ring): [number, number, number, number] {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < west) west = lon;
    if (lon > east) east = lon;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  return [west, south, east, north];
}

type Box = [west: number, south: number, east: number, north: number];

/** How far apart two boxes are, km (0 when they touch or overlap). */
function boxGapKm(a: Box, b: Box): number {
  const lon = Math.max(0, a[0] - b[2], b[0] - a[2]);
  const lat = Math.max(0, a[1] - b[3], b[1] - a[3]);
  const midLat = (Math.max(a[1], b[1]) + Math.min(a[3], b[3])) / 2;
  return haversineKm(midLat, 0, midLat + lat, lon);
}

/** How far a point is from a box, km (0 inside). */
const outsideKm = (box: Box, at: Point) => boxGapKm(box, [at.lon, at.lat, at.lon, at.lat]);

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/**
 * Parts of a city most of whose outline lies further from the city than this — a share of the
 * main part's size, beyond the main part itself — are left out.
 */
const REACH = 0.75;
const MIN_REACH_KM = 25;
/** Parts smaller than this share of the main part (a rock, a pier) are not drawn. */
const SLIVER = 0.02;
/** A part this near the city's point is right by it. */
const BESIDE_KM = 5;
/** As many points as a boundary may have (a ring of a few thousand draws without cost). */
export const MAX_BOUNDARY_POINTS = MAX_CITY_BOUNDARY_POINTS;
/** What Nominatim is asked to thin the outline to (degrees: about 30 m)… */
const POLYGON_THRESHOLD_DEG = 0.0003;
/** …and where thinning goes on from here, a step at a time, for an outline still too heavy. */
const BASE_TOLERANCE_DEG = POLYGON_THRESHOLD_DEG * 1.5;
const TOLERANCE_STEP = 1.5;

/**
 * A stretch of a city's limits is "far out" when it is a long straight run — many times the
 * usual step of the outline, and kilometres at least — that reaches well beyond where most of
 * the outline lies.
 */
const FAR_STEPS = 20;
const FAR_STEP_MIN_KM = 5;
const FAR_REACH = 2.5;
const FAR_REACH_MIN_KM = 20;
/** Next to such a stretch, the strides that bring the outline back to shore go with it. */
const STRIDE_STEPS = 8;
const STRIDE_MIN_KM = 2;
/** Trimming never leaves less than this share of an outline's points: then it stays whole. */
const TRIM_KEEPS = 0.6;

/**
 * A city's outline without the limits it has far out at sea. OpenStreetMap draws Jakarta's
 * boundary round the Thousand Islands, 130 km into the Java Sea: six straight lines of tens of
 * kilometres hung on a land boundary of some 600 short steps, which make the city a speck at
 * the foot of its own outline. Such runs are left out — the land limits stay, as one or more
 * open lines, and the coast is left to the imagery, as it is for countries on this globe.
 * A run goes only when it is both long (against the outline's usual step) and far (against
 * where most of the outline lies from the city); the long steps next to it — the rest of the
 * way across the water — go with it. Limits that are merely straight (a prairie city), or
 * merely far (a harbour district at the end of a corridor), stay.
 */
export function withoutFarLimits(ring: Ring, at: Point): Ring[] {
  // Closed: the last point is the first. Steps i → i+1 over the points before it.
  const n = ring.length - 1;
  if (n < 8) return [ring];
  const away = ring.slice(0, n).map(([lon, lat]) => haversineKm(at.lat, at.lon, lat, lon));
  const step = ring
    .slice(0, n)
    .map(([lon, lat], i) => haversineKm(lat, lon, ring[i + 1]![1], ring[i + 1]![0]));
  const usual = median(away);
  const far = Math.max(usual * FAR_REACH, usual + FAR_REACH_MIN_KM);
  const usualStep = median(step);
  const long = Math.max(FAR_STEP_MIN_KM, usualStep * FAR_STEPS);
  const cut = step.map((s, i) => s > long && (away[i]! > far || away[(i + 1) % n]! > far));
  if (!cut.includes(true)) return [ring];
  // The strides on either side of a cut are the same crossing of open water, coming ashore.
  const stride = Math.max(STRIDE_MIN_KM, usualStep * STRIDE_STEPS);
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < n; i++)
      if (!cut[i] && step[i]! > stride && (cut[(i + n - 1) % n] || cut[(i + 1) % n])) {
        cut[i] = true;
        changed = true;
      }
  }
  // What is left, as lines: from the end of one cut to the start of the next.
  const lines: Ring[] = [];
  const start = cut.indexOf(true);
  let line: Ring = [];
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (cut[i]) {
      if (line.length > 0) lines.push([...line, ring[i]!]);
      line = [];
    } else line.push(ring[i]!);
  }
  const kept = lines.reduce((sum, l) => sum + l.length, 0);
  return kept >= n * TRIM_KEEPS ? lines.filter((l) => l.length >= 2) : [ring];
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;
const isClosed = (line: Ring) =>
  line.length > 3 &&
  line[0]![0] === line[line.length - 1]![0] &&
  line[0]![1] === line[line.length - 1]![1];

/**
 * A city's limits from its area's geometry, as lines of [lon, lat]: the outline of the part
 * the city lies in, with the parts close to it (a harbour island, a borough across the water)
 * — not territory far away that belongs to it on paper (Tokyo's islands a thousand kilometres
 * out in the Pacific), nor limits far out at sea (withoutFarLimits), either of which would
 * shrink the city to a dot in its own frame. Outer limits only: enclaves inside a city
 * (Springfield, Illinois has 183) are not its border. A line is a closed ring (its last point
 * is its first) unless a stretch at sea was left out of it. Thinned to a few thousand points
 * at most. Null when nothing drawable is left.
 */
export function boundaryLines(geojson: NominatimResult['geojson'], at: Point): LonLat[][] | null {
  const parts = polygonsOf(geojson).map((poly) => {
    const ring = poly[0]!;
    const box = ringBox(ring);
    return {
      ring,
      sizeKm: haversineKm(box[1], box[0], box[3], box[2]),
      holds: ringContains(ring, at.lon, at.lat),
      awayKm: outsideKm(box, at),
    };
  });
  if (parts.length === 0) return null;
  // The part the city's own point is in; else the largest of those right by it (a harbour
  // city's point may lie in the water, beside a pier that is a part of its own); else the
  // nearest.
  const main =
    best(
      parts.filter((p) => p.holds),
      (p) => -p.sizeKm,
    ) ??
    best(
      parts.filter((p) => p.awayKm <= BESIDE_KM),
      (p) => -p.sizeKm,
    ) ??
    best(parts, (p) => p.awayKm)!;
  // Close by: most of the part's outline within reach of the city (a ring round sea territory
  // that only begins near the city is not).
  const reachKm = Math.max(MIN_REACH_KM, main.sizeKm * REACH) + main.sizeKm / 2;
  const near = (ring: Ring) =>
    median(ring.map(([lon, lat]) => haversineKm(at.lat, at.lon, lat, lon))) <= reachKm;
  const kept = parts.filter(
    (p) => p === main || (p.sizeKm >= main.sizeKm * SLIVER && near(p.ring)),
  );
  let lines = kept.flatMap((p) => (p === main ? withoutFarLimits(p.ring, at) : [p.ring]));
  const count = () => lines.reduce((sum, l) => sum + l.length, 0);
  // Thin until it is light enough; a part thinned away to nothing (a rock offshore) goes.
  for (
    let tolerance = BASE_TOLERANCE_DEG;
    count() > MAX_BOUNDARY_POINTS && tolerance <= 0.05;
    tolerance *= TOLERANCE_STEP
  )
    lines = lines
      .map((l) => (isClosed(l) ? simplifyRing(l, tolerance) : simplifyLine(l, tolerance)))
      .filter((l): l is Ring => !!l && l.length >= 2);
  if (count() > MAX_BOUNDARY_POINTS) return null;
  // Rounded, and without the points rounding has made one.
  lines = lines
    .map((l) =>
      l
        .map(([lon, lat]) => [round5(lon), round5(lat)] as LonLat)
        .filter((p, i, all) => i === 0 || p[0] !== all[i - 1]![0] || p[1] !== all[i - 1]![1]),
    )
    .filter((l) => new Set(l.map((p) => `${p[0]},${p[1]}`)).size >= 3);
  return lines.length > 0 ? lines : null;
}

/**
 * What to call the city: the name it was asked for by, as OpenStreetMap writes it ("Jakarta",
 * the place that the "Special Capital Region of Jakarta" is linked to), English first; else
 * its English name, else its own.
 */
function displayName(place: NominatimResult, asked: string): string {
  const q = norm(asked);
  const names = place.namedetails ?? {};
  const same = (s: string | undefined) => !!s && norm(s) === q;
  for (const key of ['_place_name:en', 'name:en', '_place_name'])
    if (same(names[key])) return names[key]!;
  if (same(place.name)) return place.name!;
  for (const [key, value] of Object.entries(names))
    if (NAME_KEYS.test(key))
      for (const part of value.split(';')) if (same(part)) return part.trim();
  return names['_place_name:en'] ?? names['name:en'] ?? place.name ?? asked;
}

/** A chosen result as a city. */
export function toCity(chosen: Chosen, want: CityQuery): City {
  const { place, area, kind } = chosen;
  const at = want.at ?? pointOf(place);
  const lines = area ? boundaryLines(area.geojson, at) : null;
  const address = place.address ?? {};
  return {
    name: displayName(place, want.name),
    kind,
    lat: Number(place.lat),
    lon: Number(place.lon),
    region: address.state ?? address.province ?? address.region ?? null,
    country: address.country ?? null,
    countryCode: address.country_code ?? null,
    osm: osmRef(place),
    wikidata: wikidataOf(place),
    boundary: area && lines ? { osm: osmRef(area), lines } : null,
  };
}

/* ------------------------------------------------------------------ the provider */

/** A city is asked for again after a week — and kept a month, for when asking fails. */
const FOUND_FRESH_MS = 7 * 24 * 3_600_000;
const FOUND_KEPT_MS = 30 * 24 * 3_600_000;
const NONE_TTL_MS = 24 * 3_600_000;
/** "None" from a full list of results may only mean the city was further down it. */
const NONE_CROWDED_TTL_MS = 3_600_000;
const FAILED_TTL_MS = 5 * 60_000;
/** The public server asks for at most one request a second. */
const MIN_GAP_MS = 1100;
/** Headers and body together; polygons of large cities take the public server some seconds. */
const TIMEOUT_MS = 10_000;
/** No answer is worth more of the server's memory than this (a city is some tens of kB). */
const MAX_BODY_BYTES = 6_000_000;
/**
 * How long a lookup may wait its turn. Asked for when the queue is longer (a flood of made-up
 * names), a city is "unavailable" straight away — and not remembered, so it works a moment
 * later.
 */
const MAX_QUEUE_MS = 8_000;
/** Requests to the server: this many at once after a quiet spell, then four a minute. */
const BUDGET_BURST = 20;
const BUDGET_REFILL_MS = 15_000;
/** When the server refuses: a pause for everything, doubling up to the longest. */
const PAUSE_MS = {
  busy: 60_000,
  busyMax: 30 * 60_000,
  blocked: 3_600_000,
  blockedMax: 12 * 3_600_000,
};
/** A lookup under way that has not answered in this long is taken for lost. */
const LOST_AFTER_MS = MAX_QUEUE_MS + TIMEOUT_MS + 5_000;

const UNAVAILABLE: CityLookup = { status: 'unavailable' };

interface Kept {
  answer: CityLookup;
  /** After this it is asked for again; until then (and if asking fails) it is the answer… */
  freshUntil: number;
  /** …and after this it is forgotten whatever happens. */
  keptUntil: number;
}

/** The first part of what was asked is the city's name; the rest says which one. */
function parts(asked: string): { name: string; qualifier: string } {
  const [name = '', ...rest] = asked.split(',');
  return { name: name.trim(), qualifier: rest.join(',').trim() };
}

/** The place, to about a kilometre: what the answer is kept under, and what it is tested at. */
const settled = (at: Point): Point => ({
  // Through four decimals first, as the browser sends them: the same place, the same key.
  lat: Math.round(Number(at.lat.toFixed(4)) * 100) / 100,
  lon: Math.round(Number(at.lon.toFixed(4)) * 100) / 100,
});

export class CityBoundaryProvider {
  private cache: TtlCache<Kept>;
  private underway = new Map<string, { answer: Promise<CityLookup>; since: number }>();
  /** When the next request may leave. */
  private nextSlotAt = 0;
  private tokens = BUDGET_BURST;
  private refilledAt: number | null = null;
  private pausedUntil = 0;
  private refusals = 0;

  constructor(
    private readonly o: {
      /** Off: every lookup is "unavailable" (cities get a pin). */
      enabled: boolean;
      /** A Nominatim server: "https://nominatim.openstreetmap.org". */
      baseUrl: string;
      userAgent: string;
      fetchImpl?: FetchLike;
      now?: () => number;
      health?: ProviderHealth;
      /** Tests: no waiting between requests. */
      minGapMs?: number;
    },
  ) {
    this.cache = new TtlCache<Kept>(400, () => this.now());
  }

  private now(): number {
    return (this.o.now ?? Date.now)();
  }

  /**
   * A city by name — "Lyon", or "Springfield, Illinois" to say which — and by its place or
   * country when known, with its verified limits if any.
   */
  find(query: CityQuery): Promise<CityLookup> {
    const asked = query.name.trim().replace(/\s+/g, ' ');
    const { name, qualifier } = parts(asked);
    if (!this.o.enabled || !norm(name)) return Promise.resolve(UNAVAILABLE);
    const at = query.at ? settled(query.at) : undefined;
    const want: CityQuery = {
      name,
      ...(at ? { at } : {}),
      ...(query.countryCode ? { countryCode: query.countryCode.toLowerCase() } : {}),
    };
    const key = this.key(want, qualifier);
    const kept = this.cache.get(key);
    const now = this.now();
    if (kept && kept.freshUntil > now) return Promise.resolve(kept.answer);
    const running = this.underway.get(key);
    if (running && now - running.since < LOST_AFTER_MS) return running.answer;
    const answer = this.lookUp(want, qualifier, asked)
      .then((fresh) => this.keep(key, want, fresh, kept))
      .finally(() => {
        if (this.underway.get(key)?.answer === answer) this.underway.delete(key);
      });
    this.underway.set(key, { answer, since: now });
    return answer;
  }

  private key(want: CityQuery, qualifier: string): string {
    return [
      norm(want.name),
      norm(qualifier),
      want.countryCode ?? '',
      want.at ? `${want.at.lat.toFixed(2)},${want.at.lon.toFixed(2)}` : '',
    ].join('|');
  }

  /** Remembers an answer and gives back the one to use (the last good one, if this failed). */
  private keep(key: string, want: CityQuery, fresh: Looked, old: Kept | undefined): CityLookup {
    const now = this.now();
    const { answer } = fresh;
    if (answer.status === 'unavailable') {
      // Could not ask. A city already known stays known; asking waits a few minutes.
      if (old?.answer.status === 'found' && old.keptUntil > now) {
        this.cache.set(key, { ...old, freshUntil: now + FAILED_TTL_MS }, old.keptUntil - now);
        return old.answer;
      }
      if (fresh.remember) this.remember(key, answer, FAILED_TTL_MS, FAILED_TTL_MS);
      return answer;
    }
    if (answer.status === 'none') {
      const ttl = fresh.crowded ? NONE_CROWDED_TTL_MS : NONE_TTL_MS;
      this.remember(key, answer, ttl, ttl);
      return answer;
    }
    this.remember(key, answer, FOUND_FRESH_MS, FOUND_KEPT_MS);
    // Found by name alone: the same city asked for again by its name and place (the browser,
    // fetching the limits of the city the assistant just marked) is this answer too.
    if (!want.at) {
      const { name, lat, lon } = answer.city;
      const there = this.key({ name, at: settled({ lat, lon }) }, '');
      this.remember(there, answer, FOUND_FRESH_MS, FOUND_KEPT_MS);
    }
    return answer;
  }

  private remember(key: string, answer: CityLookup, freshMs: number, keptMs: number): void {
    const now = this.now();
    this.cache.set(key, { answer, freshUntil: now + freshMs, keptUntil: now + keptMs }, keptMs);
  }

  /** May a request leave now? No: paused, the queue is long, or the budget is spent. */
  private turn(): number | null {
    const now = this.now();
    if (now < this.pausedUntil) return null;
    const gap = this.o.minGapMs ?? MIN_GAP_MS;
    const start = Math.max(now, this.nextSlotAt);
    if (start - now > MAX_QUEUE_MS) return null;
    if (this.refilledAt === null) this.refilledAt = now;
    const refill = Math.floor((now - this.refilledAt) / BUDGET_REFILL_MS);
    if (refill > 0) {
      this.tokens = Math.min(BUDGET_BURST, this.tokens + refill);
      this.refilledAt += refill * BUDGET_REFILL_MS;
    }
    if (this.tokens < 1) return null;
    this.tokens--;
    this.nextSlotAt = start + gap;
    return start - now;
  }

  /** The server refused: nothing more is asked of it for a while, longer each time. */
  private pause(status: number, retryAfter: string | null): void {
    const blocked = status === 403;
    const base = blocked ? PAUSE_MS.blocked : PAUSE_MS.busy;
    const max = blocked ? PAUSE_MS.blockedMax : PAUSE_MS.busyMax;
    const asked = Number(retryAfter) * 1000;
    const wait = Math.min(
      max,
      Number.isFinite(asked) && asked > 0 ? Math.max(asked, base) : base * 2 ** this.refusals,
    );
    const now = this.now();
    // One refusal at a time lengthens the pause: those of requests already under way when it
    // began are the same refusal. A pause is never cut short.
    if (now >= this.pausedUntil) this.refusals++;
    this.pausedUntil = Math.max(this.pausedUntil, now + wait);
  }

  private async lookUp(want: CityQuery, qualifier: string, asked: string): Promise<Looked> {
    const wait = this.turn();
    // Not asked at all: nothing to remember — the next moment may be free.
    if (wait === null) return { answer: UNAVAILABLE, remember: false };
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    // Refused while this waited its turn: not asked, and nothing remembered.
    if (this.now() < this.pausedUntil) return { answer: UNAVAILABLE, remember: false };
    const limit = want.at ? 6 : 10;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const url = new URL(`${this.o.baseUrl.replace(/\/+$/, '')}/search`);
      const p = url.searchParams;
      // The whole of what was asked ("Springfield, Illinois") finds it; its first part names it.
      p.set('q', asked);
      p.set('format', 'jsonv2');
      p.set('limit', String(limit));
      // Places people live in and their boundaries: not shops, peaks or railway stations.
      p.set('layer', 'address');
      p.set('polygon_geojson', '1');
      // About 30 m: plenty for a city seen whole, and megabytes less than the full outline.
      p.set('polygon_threshold', String(POLYGON_THRESHOLD_DEG));
      p.set('extratags', '1');
      p.set('namedetails', '1');
      p.set('addressdetails', '1');
      p.set('accept-language', 'en');
      if (want.countryCode) p.set('countrycodes', want.countryCode);
      if (want.at) {
        // Only what is round the known place: west, north, east, south of a box two degrees
        // about it. Namesakes elsewhere would be thrown away anyway.
        const { lat, lon } = want.at;
        const box = [
          Math.max(-180, lon - 2),
          Math.min(90, lat + 2),
          Math.min(180, lon + 2),
          Math.max(-90, lat - 2),
        ];
        p.set('viewbox', box.map((v) => Number(v.toFixed(4))).join(','));
        p.set('bounded', '1');
      }
      const res = await (this.o.fetchImpl ?? fetch)(url.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': this.o.userAgent },
        signal: controller.signal,
      });
      if (!res.ok) {
        if (res.status === 429 || res.status === 403 || res.status >= 500)
          this.pause(res.status, res.headers.get('retry-after'));
        throw new Error(`HTTP ${res.status}`);
      }
      if (Number(res.headers.get('content-length') ?? 0) > MAX_BODY_BYTES)
        throw new Error('answer too large');
      const body = await res.text();
      if (body.length > MAX_BODY_BYTES) throw new Error('answer too large');
      const results = z.array(ResultSchema).parse(JSON.parse(body));
      this.refusals = 0;
      this.o.health?.ok('openstreetmap');
      const chosen = chooseCity(results, want, qualifier);
      return chosen
        ? { answer: { status: 'found', city: toCity(chosen, want) }, remember: true }
        : { answer: { status: 'none' }, remember: true, crowded: results.length >= limit };
    } catch (err) {
      this.o.health?.fail('openstreetmap', err);
      return { answer: UNAVAILABLE, remember: true };
    } finally {
      clearTimeout(timer);
    }
  }
}

interface Looked {
  answer: CityLookup;
  /** Asked and answered (or failed): worth remembering. Not asked at all: not. */
  remember: boolean;
  /** "None" out of a full list of results. */
  crowded?: boolean;
}
