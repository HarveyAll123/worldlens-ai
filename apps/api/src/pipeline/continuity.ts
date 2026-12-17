/**
 * Step 8: one event per story across ingestion runs.
 *
 * Every run re-clusters the whole news window and names each cluster after its earliest article.
 * That article changes from run to run: after a restart the GDELT window refills from the newest
 * file backwards (on Workers every run starts afresh), and the window slides as time passes. The
 * same story then came back under a new id while the copies from earlier runs stayed — one
 * syndicated headline was listed six times.
 *
 * A cluster continues an earlier event when it holds at least half of that event's articles that
 * this run still sees, or carries the same specific headline at the same place within 72 hours,
 * or tells the same earthquake (quake.ts: the same magnitude, close in time and place, however
 * worded — and an identical headline about another quake, a bot's "M3.5 earthquake strikes near
 * Las Tablas, Panama" the next day, is no match). It takes the earlier id (an open card or a link
 * in a chat keeps working), and the story's articles, sources and time span add up across the
 * copies. Any other earlier event of the same story is merged into it. Nothing is deleted:
 * repositories hide merged events and send their ids on to the event that now carries the story.
 */
import {
  haversineKm,
  parseIso,
  toIso,
  type Article,
  type EventLocation,
  type WorldEvent,
} from '@worldlens/shared';
import { fnv1a64 } from '../lib/cache';
import { importanceFor, type BuiltEvent } from './build-events';
import { extractEntities } from './entities';
import {
  countryInName,
  namedPlaces,
  placeConfidence,
  resolveLocation,
  stateCandidates,
  type LocationCandidate,
} from './locate';
import {
  feltPlaces,
  namedAs,
  quakeMagnitude,
  sameQuake,
  storyMagnitudes,
  type QuakeReport,
} from './quake';

/** An event stored by an earlier run. */
export interface PriorEvent {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  lat: number;
  lon: number;
  precision: EventLocation['precision'];
  countryCode: string | null;
  articleIds: ReadonlySet<string>;
  sourceIds: ReadonlySet<string>;
  /** The articles themselves, when the event is held in memory. */
  articles?: readonly Article[];
  /**
   * Its place's name ("Chiapas, Mexico"), which says its country when the stored code is from
   * before hintCountry (locate.ts) and wrong.
   */
  locationName?: string;
  /** How sure its place is (a stored event's). */
  locationConfidence?: number;
}

/** An event of this run, with what it carries over from earlier copies of its story. */
export interface StoryEvent extends BuiltEvent {
  /** Articles of earlier copies that are stored already (not in `articles`): link them too. */
  carriedArticleIds: string[];
}

export interface Continuity {
  events: StoryEvent[];
  /** Earlier event id → id of the event that now carries its story. */
  mergedInto: Map<string, string>;
}

const HOUR = 3_600_000;
/** The clustering's limit too: articles further apart are never one event. */
export const SAME_STORY_MS = 72 * HOUR;
const SAME_PLACE_KM = 300;
/** Shorter headlines ("Live updates", "Photos of the day") recur for different stories. */
const MIN_HEADLINE_WORDS = 5;

/**
 * "Floods hit Selangor – 3,000 evacuated" → "floods hit selangor 3 000 evacuated"; null when
 * the headline is too short to stand for one story.
 */
export function headlineKey(title: string): string | null {
  const words = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return words.length >= MIN_HEADLINE_WORDS ? words.join(' ') : null;
}

/**
 * Where clustering placed a story of this run: it is compared with earlier ones there, not where
 * it is shown when that is more precise (build-events.ts), as clustering compared its articles.
 * Held in memory, it keeps this place for the next run (priorOf); loaded from the database, an
 * earlier story carries the place it is shown at, the only one stored: mostly a place in the
 * country it was grouped in, where stories that agree still agree (the M6.8 grouped on Mexico's
 * label point continues the copy shown in Chiapas).
 */
const placeOf = (b: BuiltEvent): EventLocation => b.clusterLocation ?? b.event.location;

/** An event held in memory, as a prior for the next run. */
export function priorOf(b: BuiltEvent): PriorEvent {
  const e = b.event;
  const at = placeOf(b);
  return {
    id: e.id,
    title: e.title,
    startMs: parseIso(e.time.start),
    endMs: parseIso(e.time.end ?? e.time.start),
    lat: at.lat,
    lon: at.lon,
    precision: at.precision,
    countryCode: at.countryCode ?? null,
    articleIds: new Set(b.articles.map((a) => a.id)),
    sourceIds: new Set([...b.sources.map((s) => s.id), ...b.articles.map((a) => a.sourceId)]),
    articles: b.articles,
    locationName: at.name,
  };
}

/** One prior per id: what memory and the database know about it together. */
export function mergePriors(...lists: readonly PriorEvent[][]): PriorEvent[] {
  const byId = new Map<string, PriorEvent>();
  for (const list of lists)
    for (const p of list) {
      const known = byId.get(p.id);
      byId.set(
        p.id,
        known
          ? {
              ...known,
              articleIds: new Set([...known.articleIds, ...p.articleIds]),
              sourceIds: new Set([...known.sourceIds, ...p.sourceIds]),
              articles: known.articles ?? p.articles,
            }
          : p,
      );
    }
  return [...byId.values()];
}

interface Match {
  prior: PriorEvent;
  /** Articles the two have in common. */
  shared: number;
  sameHeadline: boolean;
  sameQuake: boolean;
}

/** When and where an event is, to compare two copies of a headline. */
type Whereabouts = Pick<
  PriorEvent,
  'startMs' | 'endMs' | 'lat' | 'lon' | 'precision' | 'countryCode'
>;

const whereabouts = (b: BuiltEvent): Whereabouts => ({
  startMs: parseIso(b.event.time.start),
  endMs: parseIso(b.event.time.end ?? b.event.time.start),
  lat: placeOf(b).lat,
  lon: placeOf(b).lon,
  precision: placeOf(b).precision,
  countryCode: placeOf(b).countryCode ?? null,
});

/** When and where an earlier event is, in the country its place's name gives (when it does). */
const placed = (p: PriorEvent): Whereabouts => ({
  startMs: p.startMs,
  endMs: p.endMs,
  lat: p.lat,
  lon: p.lon,
  precision: p.precision,
  countryCode: countryInName(p.locationName, p.lat, p.lon, p.countryCode) ?? p.countryCode,
});

/**
 * Two copies of one headline tell one story within 72 hours of each other and at the same
 * place: within 300 km, or in the same country when either is placed only by its country or
 * region (GDELT puts "Washington" in the city or in the state).
 */
function oneStory(a: Whereabouts, b: Whereabouts): boolean {
  if (Math.max(a.startMs, b.startMs) - Math.min(a.endMs, b.endMs) > SAME_STORY_MS) return false;
  if (haversineKm(a.lat, a.lon, b.lat, b.lon) <= SAME_PLACE_KM) return true;
  const coarse = (x: EventLocation['precision']) => x === 'country' || x === 'region';
  return (
    (coarse(a.precision) || coarse(b.precision)) &&
    !!a.countryCode &&
    a.countryCode === b.countryCode
  );
}

/** The places a headline names, US states too: a story keeps only its words, not GDELT's hints. */
const placesIn = (headline: string): LocationCandidate[] => [
  ...namedPlaces(extractEntities(headline)),
  ...stateCandidates(headline),
];

/**
 * The places a quake's report (`h`) names where it struck, when it names the place a story is
 * placed at (`name`) only as where the quake was felt (feltPlaces): none it can place when that
 * is a place the gazetteer does not know ("…Rocks Chiapas, Sets Off Mexico City Alarms"). Null
 * when it names that place otherwise, or not at all.
 */
function struckInstead(h: string, name: string): LocationCandidate[] | null {
  const places = placesIn(h);
  const felt = feltPlaces(h, [name, ...places.map((c) => c.location.name)]);
  return felt.has(name) ? places.filter((c) => !felt.has(c.location.name)) : null;
}

/**
 * Where a quake story's reports say it struck, when they name the place it is placed at
 * (`name`) only as where the quake was felt and name another where it struck (feltPlaces):
 * "Tsunami threat to Hawaii under evaluation after magnitude 7.4 earthquake hits off Alaska"
 * was stored in Hawaii, 4,400 km from the quake. Null: it struck there, as far as they tell, or
 * somewhere they do not place.
 */
function struckElsewhere(name: string | undefined, reports: readonly string[]) {
  if (!name) return null;
  const struck: LocationCandidate[][] = [];
  for (const h of reports) {
    if (namedAs(h, name) === null) continue;
    const instead = struckInstead(h, name);
    if (!instead) return null;
    struck.push(instead);
  }
  return struck.length ? resolveLocation(struck) : null;
}

/**
 * What a story tells of an earthquake (quake.ts), or null when it gives no magnitude: the
 * magnitudes its title and articles give, where they say it struck, and when the articles that
 * give the magnitude came out (its whole span when they are not at hand: a stored event's
 * articles are not loaded).
 */
function storyQuake(
  title: string,
  articles: readonly Pick<Article, 'headline' | 'publishedAt'>[],
  where: Whereabouts,
  name: string | undefined,
): QuakeReport | null {
  const magnitudes = storyMagnitudes(
    title,
    articles.map((a) => a.headline),
  );
  if (magnitudes.length === 0) return null;
  let startMs = Infinity;
  let endMs = -Infinity;
  const reports = [title];
  for (const a of articles)
    if (quakeMagnitude(a.headline) !== null) {
      startMs = Math.min(startMs, parseIso(a.publishedAt));
      endMs = Math.max(endMs, parseIso(a.publishedAt));
      reports.push(a.headline);
    }
  if (startMs > endMs) ({ startMs, endMs } = where);
  const { lat, lon, precision, countryCode } = struckElsewhere(name, reports) ?? where;
  return {
    magnitudes,
    location: { lat, lon, precision, countryCode: countryCode ?? null },
    startMs,
    endMs,
  };
}

const priorQuake = (p: PriorEvent) =>
  storyQuake(p.title, p.articles ?? [], placed(p), p.locationName);
const builtQuake = (b: BuiltEvent) =>
  storyQuake(b.event.title, b.articles, whereabouts(b), placeOf(b).name);

/** Most shared articles first, then the same headline, the same quake, then the bigger story. */
const stronger = (a: Match, b: Match) =>
  b.shared - a.shared ||
  Number(b.sameHeadline) - Number(a.sameHeadline) ||
  Number(b.sameQuake) - Number(a.sameQuake) ||
  a.prior.startMs - b.prior.startMs ||
  (a.prior.id < b.prior.id ? -1 : a.prior.id > b.prior.id ? 1 : 0);

const byId = <T>(m: Map<string, T[]>, k: string, v: T) => {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
};

/** A new id for a cluster whose own is spoken for (by the earlier copy another cluster continues). */
function freshId(b: BuiltEvent, taken: (id: string) => boolean): string {
  const urls = b.articles.map((a) => a.url).sort();
  for (let i = 0; ; i++) {
    const id = `news-${fnv1a64(`${urls.join('\n')}#${i}`).slice(0, 14)}`;
    if (!taken(id)) return id;
  }
}

export function continueStories(
  built: readonly BuiltEvent[],
  priors: readonly PriorEvent[],
): Continuity {
  const inRun = new Set(built.flatMap((b) => b.articles.map((a) => a.id)));
  const priorsByArticle = new Map<string, PriorEvent[]>();
  const priorsByHeadline = new Map<string, PriorEvent[]>();
  const priorQuakes = new Map<PriorEvent, QuakeReport>();
  // How many of a prior's articles this run still sees: the rest left the window.
  const stillSeen = new Map<string, number>();
  for (const p of priors) {
    let n = 0;
    for (const a of p.articleIds)
      if (inRun.has(a)) {
        n++;
        byId(priorsByArticle, a, p);
      }
    stillSeen.set(p.id, n);
    const key = headlineKey(p.title);
    if (key) byId(priorsByHeadline, key, p);
    const quake = priorQuake(p);
    if (quake) priorQuakes.set(p, quake);
  }

  // Bigger stories first, ties in id order: a run is deterministic.
  const order = [...built].sort(
    (x, y) =>
      y.articles.length - x.articles.length ||
      (x.event.id < y.event.id ? -1 : x.event.id > y.event.id ? 1 : 0),
  );
  const rank = new Map(order.map((b, i) => [b, i]));
  const matches = new Map<BuiltEvent, Match[]>();
  for (const b of order) {
    const shared = new Map<PriorEvent, number>();
    for (const a of b.articles)
      for (const p of priorsByArticle.get(a.id) ?? []) shared.set(p, (shared.get(p) ?? 0) + 1);
    const found = new Map<PriorEvent, Match>();
    const match = (p: PriorEvent) => {
      let m = found.get(p);
      if (!m) {
        m = { prior: p, shared: shared.get(p) ?? 0, sameHeadline: false, sameQuake: false };
        found.set(p, m);
      }
      return m;
    };
    for (const [p, n] of shared) if (2 * n >= stillSeen.get(p.id)!) match(p);
    const key = headlineKey(b.event.title);
    const here = whereabouts(b);
    const quake = builtQuake(b);
    for (const p of key ? (priorsByHeadline.get(key) ?? []) : []) {
      const q = priorQuakes.get(p);
      if (!oneStory(here, placed(p)) || (quake && q && sameQuake(quake, q) === false)) continue;
      match(p).sameHeadline = true;
    }
    if (quake)
      for (const [p, q] of priorQuakes) if (sameQuake(quake, q) === true) match(p).sameQuake = true;
    matches.set(b, [...found.values()].sort(stronger));
  }

  // Strongest links first, across all clusters: shared articles outweigh a shared headline, so
  // a big cluster with the same headline cannot take the copy whose articles another one holds.
  const pairs = [...matches]
    .flatMap(([b, ms]) => ms.map((m) => ({ b, m })))
    .sort((x, y) => stronger(x.m, y.m) || rank.get(x.b)! - rank.get(y.b)!);
  // Each cluster continues at most one earlier copy, and each copy goes on in one cluster.
  const continued = new Map<BuiltEvent, PriorEvent>();
  const claimed = new Set<string>();
  for (const { b, m } of pairs) {
    if (continued.has(b) || claimed.has(m.prior.id)) continue;
    continued.set(b, m.prior);
    claimed.add(m.prior.id);
  }

  // Ids: the continued one; else the cluster's own, unless an earlier copy of a story has it.
  const spoken = new Set<string>();
  for (const ms of matches.values()) for (const m of ms) spoken.add(m.prior.id);
  const idOf = new Map<BuiltEvent, string>();
  for (const [b, p] of continued) idOf.set(b, p.id);
  const used = new Set(idOf.values());
  for (const b of order) {
    if (idOf.has(b)) continue;
    const taken = (id: string) => spoken.has(id) || used.has(id);
    const id = taken(b.event.id) ? freshId(b, taken) : b.event.id;
    idOf.set(b, id);
    used.add(id);
  }

  // Earlier copies nobody continues join the cluster they match best.
  const mergedInto = new Map<string, string>();
  const absorbed = new Map<BuiltEvent, PriorEvent[]>();
  for (const { b, m } of pairs) {
    if (claimed.has(m.prior.id) || mergedInto.has(m.prior.id)) continue;
    mergedInto.set(m.prior.id, idOf.get(b)!);
    absorbed.set(b, [...(absorbed.get(b) ?? []), m.prior]);
  }

  const events = built.map((b): StoryEvent => {
    const copies = [continued.get(b), ...(absorbed.get(b) ?? [])].filter(
      (p): p is PriorEvent => !!p,
    );
    const id = idOf.get(b)!;
    if (copies.length === 0 && id === b.event.id) return { ...b, carriedArticleIds: [] };
    // The story's articles: this run's, those earlier copies hold in memory, then the ids of
    // the ones only the database has.
    const articles = [...b.articles];
    const held = new Set(articles.map((a) => a.id));
    for (const p of copies)
      for (const a of p.articles ?? [])
        if (!held.has(a.id)) {
          held.add(a.id);
          articles.push(a);
        }
    const carried = new Set<string>();
    for (const p of copies) for (const a of p.articleIds) if (!held.has(a)) carried.add(a);
    const sources = new Set([...b.sources.map((s) => s.id), ...b.articles.map((a) => a.sourceId)]);
    let { startMs, endMs } = whereabouts(b);
    for (const p of copies) {
      startMs = Math.min(startMs, p.startMs);
      endMs = Math.max(endMs, p.endMs);
      for (const s of p.sourceIds) sources.add(s);
    }
    const time = { ...b.event.time, start: toIso(startMs) };
    if (endMs - startMs > HOUR) time.end = toIso(endMs);
    else delete time.end;
    const updatedMs = Math.max(endMs, parseIso(b.event.updatedAt ?? b.event.time.start));
    return {
      ...b,
      articles,
      carriedArticleIds: [...carried].sort(),
      event: {
        ...b.event,
        id,
        time,
        articleCount: Math.max(b.event.articleCount, held.size + carried.size),
        sourceCount: Math.max(b.event.sourceCount, sources.size),
        importance: Math.max(
          b.event.importance,
          importanceFor(sources.size),
        ) as WorldEvent['importance'],
        updatedAt: toIso(updatedMs),
      },
    };
  });
  return { events, mergedInto };
}

/**
 * Copies of one story among stored events, as ingestions left them before stories kept their
 * ids: two are one story when most of the smaller one's articles are in the other, they carry
 * the same specific headline close in time and place (and not about two quakes), or they tell
 * the same earthquake (quake.ts; for a stored event, by its title). Each copy → the event its
 * story is kept in: the one with the most articles, then the first reported.
 */
export function duplicateCopies(stored: readonly PriorEvent[]): Map<string, string> {
  const root = new Map(stored.map((p) => [p.id, p.id]));
  const find = (id: string): string => {
    let r = id;
    while (root.get(r) !== r) r = root.get(r)!;
    root.set(id, r);
    return r;
  };
  const join = (a: PriorEvent, b: PriorEvent) => root.set(find(a.id), find(b.id));
  const byArticle = new Map<string, PriorEvent[]>();
  const byHeadline = new Map<string, PriorEvent[]>();
  const quakes = new Map<PriorEvent, QuakeReport>();
  for (const p of stored) {
    for (const a of p.articleIds) byId(byArticle, a, p);
    const key = headlineKey(p.title);
    if (key) byId(byHeadline, key, p);
    const quake = priorQuake(p);
    if (quake) quakes.set(p, quake);
  }
  const tried = new Set<string>();
  for (const group of byArticle.values())
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i]!;
        const b = group[j]!;
        const pair = a.id < b.id ? `${a.id} ${b.id}` : `${b.id} ${a.id}`;
        if (tried.has(pair)) continue;
        tried.add(pair);
        let shared = 0;
        for (const x of a.articleIds) if (b.articleIds.has(x)) shared++;
        if (2 * shared >= Math.min(a.articleIds.size, b.articleIds.size)) join(a, b);
      }
  for (const group of byHeadline.values())
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const [a, b] = [group[i]!, group[j]!];
        const [qa, qb] = [quakes.get(a), quakes.get(b)];
        if (oneStory(placed(a), placed(b)) && !(qa && qb && sameQuake(qa, qb) === false))
          join(a, b);
      }
  // Earthquake stories in the order they began: those further apart than a quake stays news
  // (72 hours) are never the same quake.
  const told = [...quakes].sort(([, x], [, y]) => x.startMs - y.startMs);
  for (let i = 0; i < told.length; i++)
    for (let j = i + 1; j < told.length; j++) {
      const [a, qa] = told[i]!;
      const [b, qb] = told[j]!;
      if (qb.startMs - qa.endMs > SAME_STORY_MS) break;
      if (sameQuake(qa, qb) === true) join(a, b);
    }

  const stories = new Map<string, PriorEvent[]>();
  for (const p of stored) byId(stories, find(p.id), p);
  const kept = (a: PriorEvent, b: PriorEvent) =>
    b.articleIds.size - a.articleIds.size ||
    a.startMs - b.startMs ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const into = new Map<string, string>();
  for (const copies of stories.values()) {
    if (copies.length < 2) continue;
    const [keeper, ...others] = [...copies].sort(kept);
    for (const c of others) into.set(c.id, keeper!.id);
  }
  return into;
}

/** A place a kept story moves to (keptPlace). */
export interface KeptPlace {
  name: string;
  lat: number;
  lon: number;
  precision: EventLocation['precision'];
  countryCode: string;
  confidence: number;
}

/** More precise places first: where a quake's copies name places alike (keptPlace). */
const SPECIFIC: Record<EventLocation['precision'], number> = {
  exact: 0,
  city: 1,
  region: 2,
  approximate: 3,
  country: 4,
};

/**
 * Where a story kept in one of its stored copies is shown (duplicateCopies, then the tidy-up):
 * when the kept copy is placed only by its country, the place in that country its copies'
 * articles name most. The copies of the M6.8 off Chiapas (30 Nov 2026) are kept in the one with
 * the most articles, on Mexico's label point, 1,400 km from Chiapas; another was placed in
 * Chiapas. As where a run shows a quake (build-events.ts), a quake's copy placed where its title
 * says the quake was felt, while it names another place where it struck, does not count
 * ("Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro"). Places
 * named alike leave a story in its country, as a run leaves Pakistan's floods named once in
 * Karachi and once in Lahore; but a quake struck one place, and its country's label point is
 * none of them: it goes to the more precise place, then the surer, then the first reported. A
 * copy placed in another country does not move it. Its confidence is the place's share of the
 * story's articles (locate.ts). Null: it stays where it is.
 */
export function keptPlace(kept: PriorEvent, copies: readonly PriorEvent[]): KeptPlace | null {
  const country = placed(kept).countryCode;
  if (kept.precision !== 'country' || !country) return null;
  const all = new Set<string>();
  const places = new Map<string, { p: PriorEvent; articles: Set<string> }>();
  let quake = false;
  for (const p of [kept, ...copies]) {
    for (const a of p.articleIds) all.add(a);
    const report = quakeMagnitude(p.title) !== null;
    quake ||= report;
    if (p.precision === 'country' || placed(p).countryCode !== country) continue;
    if (report && p.locationName && struckInstead(p.title, p.locationName)) continue;
    const key = `${p.precision} ${p.lat.toFixed(3)} ${p.lon.toFixed(3)}`;
    const v = places.get(key) ?? { p, articles: new Set<string>() };
    for (const a of p.articleIds) v.articles.add(a);
    places.set(key, v);
  }
  const [best, next] = [...places.values()].sort(
    (x, y) =>
      y.articles.size - x.articles.size ||
      SPECIFIC[x.p.precision] - SPECIFIC[y.p.precision] ||
      (y.p.locationConfidence ?? 0) - (x.p.locationConfidence ?? 0) ||
      x.p.startMs - y.p.startMs ||
      (x.p.id < y.p.id ? -1 : x.p.id > y.p.id ? 1 : 0),
  );
  if (!best || (!quake && next && next.articles.size === best.articles.size)) return null;
  const { p } = best;
  return {
    name: p.locationName ?? kept.locationName ?? '',
    lat: p.lat,
    lon: p.lon,
    precision: p.precision,
    countryCode: country,
    confidence: placeConfidence(p.locationConfidence ?? 0.6, best.articles.size / all.size),
  };
}
