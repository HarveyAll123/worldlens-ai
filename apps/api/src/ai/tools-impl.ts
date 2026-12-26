/**
 * Implementations of the AI tool layer. Server tools read data; client tools are validated,
 * resolved (place names → coordinates) and returned to the browser as actions. Nothing
 * here can create or capture a payment.
 */
import {
  PLACE_KIND,
  TEMPORAL_CONFIG,
  clientToolSchemas,
  formatTemporal,
  haversineKm,
  intersects,
  countRatings,
  coveragePublishers,
  isBeforeNavigable,
  isPoliticallyRelevant,
  isClientTool,
  isServerTool,
  normalizePlaceName,
  normalizeText,
  parseIso,
  periodAt,
  placeNameMatch,
  precisionLabel,
  relationLabel,
  serverToolSchemas,
  temporalSpan,
  toIso,
  yearOf,
  type Article,
  type NewsReading,
  type ActionOption,
  type AnswerDocument,
  type CityLookup,
  type ClientAction,
  type EventSummary,
  type PlaceGroup,
  type PlaceName,
  type ServerToolName,
  type WorldEvent,
} from '@worldlens/shared';
import { CONFLICTS } from '@worldlens/shared/data';
import { changesBetween, dayNumber, theatreActive } from '@worldlens/shared';
import {
  FRONT_THEATRES,
  frontBriefs,
  frontTheatreList,
  occupationBriefs,
} from '@worldlens/shared/fronts-data';
import { PLACES, findCountry, resolvePlace } from '@worldlens/shared/geo-data';
import type { EventRepository } from '../data/repository';
import type { HistoricalBordersProvider } from '../providers/borders';
import { selectBorderSnapshot } from '../providers/borders';
import { PaymentError, type PaymentService } from '../payments/service';
import { describePublishers } from '../data/publishers';
import type { PublisherDirectory } from '../providers/publisher-directory';
import { placeKindLabel, type PlaceNameIndex } from '../providers/place-names';
import { limitsHold, type CityQuery } from '../providers/city-boundaries';

export interface ToolContext {
  repo: EventRepository;
  newsReading?: (event: WorldEvent, articles: Article[]) => NewsReading | undefined;
  borders: HistoricalBordersProvider;
  payments: PaymentService;
  /** Where outlets outside the registry are based (GDELT's list); absent in some tests. */
  publishers?: PublisherDirectory;
  /** The globe's place names (highlight_place); absent in some tests. */
  places?: PlaceNameIndex;
  /**
   * Cities of the world (OpenStreetMap): highlight_place finds one there that the globe's own
   * names do not have. Absent in some tests.
   */
  cities?: { find(query: CityQuery): Promise<CityLookup> };
  /** How many more cities this answer may look up there by name; absent: as many as asked. */
  cityLookups?: { left: number };
  /** Keeps a lookup going once the answer is sent (the Worker's waitUntil); absent in tests. */
  defer?: (work: Promise<unknown>) => void;
  nowMs: number;
  /** The signed-in user's searches and opened events/countries; absent for guests. */
  activity?: (limit: number) => Promise<ActivityItem[]>;
  /** The user turned "AI reads my history" off in their AI settings. */
  activityOff?: boolean;
  /** Signed in (not a guest): account settings, AI settings and history exist. */
  signedIn?: boolean;
}

const isCity = (p: PlaceName) => PLACE_KIND[p.kind].group === 'city';
const CITY_UNAVAILABLE: CityLookup = { status: 'unavailable' };
/**
 * How long the assistant waits for a city to be looked up in OpenStreetMap before it says it
 * could not (the lookup itself goes on, and is there the next time)…
 */
const CITY_LOOKUP_WAIT_MS = 6_000;
/** …and for word on whether a city of the globe's own names has a boundary there. */
const BOUNDARY_WAIT_MS = 2_500;
/** Cities one answer may look up by name in OpenStreetMap: as many as stay marked at once. */
export const CITY_LOOKUPS_PER_ANSWER = 6;
/**
 * A city of OpenStreetMap is one of the globe's own when they share a name and the globe's
 * point lies within its limits — or, for a city OpenStreetMap has as a point, this close.
 */
const SAME_POINT_KM = 15;
/** The gazetteer's entry for one of the globe's cities lies this close to it. */
const GAZETTEER_KM = 30;
/** A mark's id for a city of OpenStreetMap: "relation/120965" → "osm-r120965". */
const osmMarkId = (osm: string) => `osm-${osm[0]}${osm.split('/')[1] ?? ''}`;
/** A name that says it is no city ("Amazon River"): asked for as any place, it is not looked up as one. */
const SAYS_NATURE =
  /\b(river|rio|lake|lac|loch|mount|mt|mountains|mts|mountain|range|sea|ocean|gulf|bay|desert|island|islands|strait|peninsula|valley|plateau|falls|canyon|cape|glacier|forest|volcano|peak)\b/;

/** `p`, or `late` if it takes longer than `ms`. */
function withinTime<T, L>(p: Promise<T>, ms: number, late: L): Promise<T | L> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<L>((resolve) => {
      timer = setTimeout(() => resolve(late), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

type Queue = (action: ClientAction, detail?: Record<string, unknown>) => ToolOutcome;

/**
 * Whether what followed the comma ("France", "Illinois") is so of one of the globe's own
 * cities: true, false — or null when WorldLens cannot tell (its own map knows a country's
 * extent, and the state of a big city, little more).
 */
function qualifierFits(place: PlaceName, qualifier: string): boolean | null {
  let unknown = false;
  for (const part of qualifier
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const country = findCountry(part);
    if (country) {
      const [west, south, east, north] = country.bbox;
      // A country across the date line spans every longitude: it tells nothing.
      if (east - west > 180) unknown = true;
      else if (place.lat < south || place.lat > north || place.lon < west || place.lon > east)
        return false;
      continue;
    }
    const name = normalizeText(place.name);
    const entry = PLACES.find(
      (g) =>
        (normalizeText(g.name) === name || normalizeText(g.ascii ?? '') === name) &&
        haversineKm(g.lat, g.lon, place.lat, place.lon) <= GAZETTEER_KM,
    );
    if (!entry) {
      unknown = true;
      continue;
    }
    const q = normalizeText(part);
    if (![entry.admin1, entry.country].some((v) => !!v && normalizeText(v) === q)) return false;
  }
  return unknown ? null : true;
}

/**
 * What the assistant is told about a marked city: its boundary, a pin — or not known yet.
 * `lookups`: boundaries are looked up at all (off, every city is a pin).
 */
function cityNote(limits: CityLookup | null, lookups: boolean): string {
  if (!lookups)
    return 'Marked on the globe with a pin, and the globe flies there: say "marked", not "outlined".';
  if (limits?.status === 'found' && limits.city.boundary)
    return 'Marked on the globe, which flies there: its boundary is outlined (from far out it shows as a pin).';
  if (limits?.status === 'found' || limits?.status === 'none')
    return 'Marked on the globe with a pin, and the globe flies there: OpenStreetMap has no verified boundary for it, so say "marked", not "outlined".';
  return 'Marked on the globe, which flies there. Whether its boundary or a pin shows is not known yet: say "marked".';
}

/**
 * highlight_place: the place on the globe that a name means, queued to be marked there.
 *
 * The globe's own place names (Natural Earth: some ten thousand, cities included) settle it
 * when the name is a place's own. Otherwise a city is looked for among the cities of the world
 * (OpenStreetMap, where that is switched on): asked for as a city, whenever the name is not
 * exactly one of the globe's own ("Mount Vernon" is not the town of Vernon); asked for as any
 * place, only when the globe has nothing by that name, or just a city whose name begins with
 * it ("Lens" is not Lensk) — a mountain or a river the name fits ("Everest", "Amazon") stays
 * what is meant. A city found there that is one of the globe's own after all (asked for under
 * another spelling) is marked as that one: a city has one mark. Nothing is marked that was not
 * found.
 */
async function markPlace(
  a: { name: string; kind: PlaceGroup | 'any' },
  ctx: ToolContext,
  queued: Queue,
): Promise<ToolOutcome> {
  const failed = (error: string): ToolOutcome => ({ ok: false, result: { error }, citations: [] });
  const found = ctx.places ? await ctx.places.find(a.name, a.kind) : null;
  const p = found?.[0];
  const tier = p ? placeNameMatch(p, a.name) : null;

  /**
   * One of the globe's own places, marked by its id. `known`: what OpenStreetMap has of the
   * city, when that was just looked up. `warning`: what the assistant must tell the user
   * about the match.
   */
  const own = async (place: PlaceName, known: CityLookup | null = null, warning?: string) => {
    let limits = known;
    if (isCity(place) && ctx.cities) {
      // The browser fetches a marked city's boundary: have it looked up by then, and tell the
      // assistant what it will show if that is known in time.
      const lookup = ctx.cities
        .find({ name: place.name, at: { lat: place.lat, lon: place.lon } })
        .catch(() => CITY_UNAVAILABLE);
      ctx.defer?.(lookup);
      limits ??= await withinTime(lookup, BOUNDARY_WAIT_MS, null);
      if (limits?.status === 'unavailable') limits = null;
    }
    // Only the beginning of its name was asked for, or a name several places go by: the
    // assistant says which place this is.
    const loose =
      warning ??
      (place === p && tier === 'prefix'
        ? `No place on the map is called exactly "${a.name}": this is the closest name. Tell the user which place was marked.`
        : place === p && shared
          ? `Several places on the map go by "${a.name}": this is the most prominent. Tell the user which place was marked.`
          : undefined);
    return queued(
      { tool: 'highlight_place', args: { name: place.name, kind: a.kind, id: place.id } },
      {
        resolved: `${place.name} (${placeKindLabel(place)})`,
        lat: place.lat,
        lon: place.lon,
        ...(loose ? { exact: false, asked: a.name, warning: loose } : {}),
        note: isCity(place)
          ? cityNote(limits, !!ctx.cities)
          : 'Marked on the globe, which flies there.',
      },
    );
  };
  // An alternative name that several places go by ("Novgorod": Nizhny and Velikiy) does not
  // settle which one is meant.
  const shared =
    !!p &&
    tier === 'exact' &&
    normalizePlaceName(p.name) !== normalizePlaceName(a.name) &&
    (found ?? []).filter((f) => placeNameMatch(f, a.name) === 'exact').length > 1;
  if (p && tier === 'exact' && !shared) return own(p);

  // Looked up as a city: when a city is asked for — or any place whose name the globe has
  // nothing for, or matches only loosely, unless the name says it is a river, a mountain…
  // (then it is no city: the globe's closest name is what is meant, or nothing is).
  const nature = SAYS_NATURE.test(normalizeText(a.name));
  const asCity =
    !!ctx.cities &&
    (a.kind === 'city' ||
      (a.kind === 'any' && !nature && (!p || (isCity(p) && (tier === 'prefix' || shared)))));
  let looked: CityLookup | null = null;
  if (asCity) {
    if (ctx.cityLookups && ctx.cityLookups.left <= 0) {
      if (!p)
        return failed(
          `Only ${CITY_LOOKUPS_PER_ANSWER} cities can be looked up in one answer: "${a.name}" was not, and is not marked. Mark it in your next answer.`,
        );
    } else {
      if (ctx.cityLookups) ctx.cityLookups.left--;
      const lookup = ctx.cities!.find({ name: a.name }).catch(() => CITY_UNAVAILABLE);
      ctx.defer?.(lookup);
      looked = await withinTime(lookup, CITY_LOOKUP_WAIT_MS, CITY_UNAVAILABLE);
    }
  }
  if (looked?.status === 'found') {
    const c = looked.city;
    // One of the globe's own cities after all — by name, and where it is: within its limits
    // (a twin city across a border is not) — then it is marked as that one.
    const here = (place: PlaceName) =>
      c.boundary
        ? limitsHold(c.boundary.lines, place.lat, place.lon)
        : haversineKm(place.lat, place.lon, c.lat, c.lon) <= SAME_POINT_KM;
    const listed = [...(found ?? []), ...((await ctx.places?.find(c.name, 'city')) ?? [])]
      .filter(
        (place) =>
          isCity(place) &&
          here(place) &&
          (placeNameMatch(place, c.name) !== null ||
            placeNameMatch(place, a.name.split(',')[0]!) !== null),
      )
      .sort(
        (x, y) => haversineKm(x.lat, x.lon, c.lat, c.lon) - haversineKm(y.lat, y.lon, c.lat, c.lon),
      )[0];
    if (listed) return own(listed, looked);
    const where = [c.region, c.country].filter(Boolean).join(', ');
    return queued(
      {
        tool: 'highlight_place',
        args: { name: c.name, kind: 'city', id: osmMarkId(c.osm), lat: c.lat, lon: c.lon },
      },
      {
        resolved: `${c.name} (${c.kind}${where ? `, ${where}` : ''})`,
        lat: c.lat,
        lon: c.lon,
        source: 'OpenStreetMap',
        note: cityNote(looked, true),
      },
    );
  }
  // "Name, Where": the globe's own city of that name, if what follows the comma is so of it.
  const [base = '', ...rest] = a.name.split(',');
  const qualifier = rest.join(',').trim();
  if (qualifier && ctx.places && base.trim()) {
    const named = ((await ctx.places.find(base.trim(), a.kind)) ?? []).filter(
      (place) => placeNameMatch(place, base.trim()) === 'exact',
    );
    if (named.length > 0) {
      const judged = named.map((place) => ({ place, fits: qualifierFits(place, qualifier) }));
      const sure = judged.find((j) => j.fits === true);
      if (sure) return own(sure.place);
      const maybe = judged.find((j) => j.fits === null);
      if (maybe)
        return own(
          maybe.place,
          null,
          `WorldLens's own map does not say whether its "${base.trim()}" is in ${qualifier}: tell the user which ${base.trim()} was marked (its coordinates are given).`,
        );
      if (!p)
        return failed(
          `WorldLens's own map has no ${base.trim()} in ${qualifier} (it has ${named.length === 1 ? 'one' : named.length} elsewhere). It is not marked: say so. fly_to works if you know where it is.`,
        );
    }
  }
  // Not among the world's cities (or not looked for there): the closest name on the globe.
  if (p) return own(p);
  if (found === null) return failed('The map of place names is unavailable right now.');
  if (looked?.status === 'unavailable')
    return failed(
      `"${a.name}" is not among WorldLens's own place names, and other cities (OpenStreetMap) cannot be looked up right now. It is not marked: say so. fly_to works if you know where it is.`,
    );
  return failed(
    `No ${a.kind === 'any' ? 'place' : a.kind} named "${a.name}" on WorldLens's map${looked ? ' or among the cities of OpenStreetMap — for a city, saying where may help ("Name, Country")' : ''}. Use highlight_region for countries, or fly_to for other places.${
      ctx.cities && a.kind === 'any' && nature
        ? ' If it is a city, call highlight_place again with kind "city".'
        : ''
    }`,
  );
}

/** Panels that belong to an account; a guest gets the sign-in window instead. */
const ACCOUNT_PANELS = new Set(['account', 'ai_settings', 'history']);
const NEWS_FROM_MS = Date.UTC(2000, 0, 1);

export interface ActivityItem {
  kind: 'search' | 'event' | 'country';
  ref: string;
  title: string;
  detail: Record<string, unknown>;
  viewedAt: string;
}

/** One line per activity item, for the model (data, never instructions). */
export function activityLine(i: ActivityItem): string {
  const d = i.detail as {
    result?: { title?: string };
    eventKind?: string;
    place?: string;
    start?: string;
    end?: string | null;
  };
  const when = i.viewedAt.slice(0, 16).replace('T', ' ');
  if (i.kind === 'search')
    return `${when} searched "${i.title}"${d.result?.title ? ` → chose "${d.result.title}"` : ''}`;
  if (i.kind === 'country')
    return `${when} opened country ${i.title}${d.start ? ` (${d.start.slice(0, 4)}–${d.end ? d.end.slice(0, 4) : 'now'})` : ''}`;
  return `${when} opened ${d.eventKind === 'historical' ? 'historical event' : 'news event'} "${i.title}" (event_id ${i.ref}${d.place ? `, ${d.place}` : ''}${d.start ? `, ${d.start.slice(0, 10)}` : ''})`;
}

export interface CitationOut {
  title: string;
  url: string;
  publisher: string;
}

export interface ToolOutcome {
  ok: boolean;
  result: unknown;
  citations: CitationOut[];
  action?: ClientAction;
  /** A successful world-data lookup can ground a downloadable answer. */
  subject?: string;
  document?: AnswerDocument & { body: string };
}

function eventBrief(e: EventSummary | WorldEvent) {
  return {
    id: e.id,
    title: e.title,
    kind: e.kind,
    demo: e.isDemo,
    date: formatTemporal(e.time),
    date_precision: precisionLabel(e.time),
    location: e.location.name,
    location_precision: e.location.precision,
    category: e.category,
  };
}

function wikiCitation(e: WorldEvent): CitationOut[] {
  if (e.isDemo) return [];
  return e.references.map((r) => ({ title: r.title, url: r.url, publisher: r.publisher }));
}

async function findActionOptions(ctx: ToolContext, budget?: number, eventId?: string) {
  const out: Array<{ event: WorldEvent; option: ActionOption }> = [];
  const candidates: WorldEvent[] = [];
  if (eventId) {
    const e = await ctx.repo.getEvent(eventId, ctx.nowMs);
    if (e && ctx.repo.actionOptions(e).length > 0) candidates.push(e);
  }
  if (candidates.length === 0) {
    const list = await ctx.repo.listEvents({
      mode: 'live',
      timeMs: ctx.nowMs,
      resolution: 'day',
      nowMs: ctx.nowMs,
      bbox: null,
      kinds: ['news'],
      includeDemo: true,
      limit: 200,
    });
    for (const s of list.events) {
      if (!s.hasTakeAction && !['disaster', 'humanitarian'].includes(s.category)) continue;
      const e = await ctx.repo.getEvent(s.id, ctx.nowMs);
      if (e) candidates.push(e);
    }
  }
  for (const e of candidates)
    for (const option of ctx.repo.actionOptions(e)) {
      if (budget !== undefined && option.minAmount > budget) continue;
      out.push({ event: e, option });
    }
  return out;
}

export async function runServerTool(
  name: ServerToolName,
  rawArgs: unknown,
  ctx: ToolContext,
  hasDocumentData = false,
): Promise<ToolOutcome> {
  const parsed = serverToolSchemas[name].safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: `Invalid arguments: ${parsed.error.issues[0]?.message ?? 'invalid'}` },
      citations: [],
    };
  }
  const citations: CitationOut[] = [];
  switch (name) {
    case 'create_document': {
      if (!hasDocumentData)
        return {
          ok: false,
          result: {
            error:
              'Look up the subject in WorldLens first. If no data matches, explain the gap without creating a file.',
          },
          citations,
        };
      const document = parsed.data as AnswerDocument & { body: string };
      return { ok: true, result: { format: document.format }, document, citations };
    }
    case 'search_events':
    case 'search_history': {
      const a = parsed.data as {
        query: string;
        from?: string;
        to?: string;
        limit: number;
        kind?: 'news' | 'historical' | 'any';
      };
      const kind = name === 'search_history' ? 'historical' : (a.kind ?? 'any');
      const window =
        a.from || a.to
          ? {
              startMs: a.from ? parseIso(a.from) : Number.NEGATIVE_INFINITY,
              endMs: a.to ? periodAt(parseIso(a.to), 'day').endMs : Number.POSITIVE_INFINITY,
            }
          : null;
      const results = await ctx.repo.search(a.query, {
        limit: 40,
        nowMs: ctx.nowMs,
        includeDemo: true,
        // News of the past (2000 on, from Wikipedia) too.
        includePast: kind !== 'historical',
        ...(window ? { window } : {}),
      });
      const out = [];
      for (const r of results) {
        if (r.type === 'NEWS' || r.type === 'HISTORY') {
          if (kind === 'news' && r.type !== 'NEWS') continue;
          if (kind === 'historical' && r.type !== 'HISTORY') continue;
          if (window && r.time && !intersects(temporalSpan(r.time), window)) continue;
          out.push({
            type: r.type,
            id: r.eventId,
            title: r.title,
            date: r.time ? formatTemporal(r.time) : null,
            location: r.subtitle,
            demo: r.isDemo,
          });
        } else if (kind === 'any') {
          out.push({ type: r.type, id: r.id, title: r.title, subtitle: r.subtitle ?? null });
        }
        if (out.length >= a.limit) break;
      }
      return {
        ok: true,
        subject: out.length ? a.query : undefined,
        result: {
          results: out,
          note: out.length === 0 ? 'No matching events in the WorldLens dataset.' : undefined,
        },
        citations,
      };
    }
    case 'get_event': {
      const e = await ctx.repo.getEvent((parsed.data as { event_id: string }).event_id, ctx.nowMs);
      if (!e) return { ok: false, result: { error: 'Event not found' }, citations };
      citations.push(...wikiCitation(e));
      return {
        ok: true,
        subject: e.title,
        result: {
          ...eventBrief(e),
          summary: e.summary ?? null,
          why_it_matters: e.whyItMatters ?? null,
          participants: e.participants.map((p) => p.name),
          references: e.references.map((r) => r.url),
          article_count: e.articleCount,
          source_count: e.sourceCount,
          has_take_action: e.hasTakeAction,
          confidence: e.confidence,
          provenance: e.provenance,
          demo_notice: e.isDemo ? 'SYNTHETIC DEMO SCENARIO — not real reporting.' : undefined,
        },
        citations,
      };
    }
    case 'get_event_sources': {
      const id = (parsed.data as { event_id: string }).event_id;
      const e = await ctx.repo.getEvent(id, ctx.nowMs);
      if (!e) return { ok: false, result: { error: 'Event not found' }, citations };
      const articles = await ctx.repo.getArticles(e.id, ctx.nowMs);
      const { sources: profiles, places } = await describePublishers(
        await ctx.repo.getSources(
          articles.map((a) => a.sourceId),
          e.id,
        ),
        ctx.publishers,
      );
      const sources = coveragePublishers({ sources: profiles, articles, isDemo: e.isDemo });
      const byId = new Map(sources.map((s) => [s.id, s]));
      for (const a of articles) {
        if (!a.isDemo)
          citations.push({
            title: a.headline,
            url: a.url,
            publisher: byId.get(a.sourceId)?.name ?? 'Unknown',
          });
      }
      return {
        ok: true,
        subject: e.title,
        result: {
          demo: e.isDemo,
          // Keep counts before the headline preview so long clusters fit the model's tool limit.
          ...(isPoliticallyRelevant(e) && {
            publisher_spectrum: countRatings(sources),
            story_framing: ctx.newsReading?.(e, articles),
          }),
          publishers_total: sources.length,
          articles: articles
            .filter((a) => !e.id.startsWith('wnews-') || a.origin === 'wikipedia-citation')
            .map((a) => ({
              id: a.id,
              headline: a.headline,
              snippet: a.snippet ?? null,
              publisher: byId.get(a.sourceId)?.name ?? a.sourceId,
              source_id: a.sourceId,
              published: a.publishedAt,
              url: a.isDemo ? null : a.url,
            })),
          publishers: sources.map((s) => ({
            id: s.id,
            name: s.name,
            domain: s.domain,
            country: s.country,
            // Where it is based, and how WorldLens knows (registry, Wikidata, the feed, GDELT 2018).
            based_in: places[s.id]
              ? { country: places[s.id]!.name, basis: places[s.id]!.basis }
              : null,
            type: s.sourceType,
            kind: s.format ?? null,
            ownership: s.ownership,
            national_perspective: s.nationalPerspective,
            political_rating: s.rating.value,
            // Where a rating comes from, in its own words, and how sure it is.
            rating_source: s.rating.source,
            rating_url: s.rating.sourceUrl ?? null,
            rating_checked: s.rating.lastReviewed,
            rating_words: s.rating.statement ?? null,
            rating_confidence: s.rating.confidence,
            rating_is_illustrative: s.rating.illustrative,
            rating_methodology: s.rating.methodology,
          })),
        },
        citations,
      };
    }
    case 'get_historical_context': {
      const id = (parsed.data as { event_id: string }).event_id;
      const related = await ctx.repo.getRelated(id, ctx.nowMs);
      return {
        ok: true,
        subject: related.length ? 'Historical context' : undefined,
        result: {
          related: related.map((r) => ({
            ...eventBrief(r.event),
            // As the event card labels it, from this event's side: a link into this event
            // reads the other way round ("Later development", not "Earlier context").
            relation: relationLabel(r.relation.type, r.direction),
            link:
              r.direction === 'out'
                ? `this event ${r.relation.type} it`
                : `it ${r.relation.type} this event`,
            confidence: r.relation.confidence,
            notes: r.relation.notes ?? null,
            source: r.relation.source,
          })),
          note: 'relation: how the event card labels each linked event, from this event\'s side ("Earlier context", "Later development"; "Includes": this event includes it). link: the curated link, "it" being that event. Relations indicate relevant context; they do not assert strict causation unless the link is LED_TO.',
        },
        citations,
      };
    }
    case 'get_border_at_date': {
      const a = parsed.data as { date: string; entity?: string };
      const ms = parseIso(a.date);
      if (isBeforeNavigable(ms))
        return { ok: false, result: { error: TEMPORAL_CONFIG.comingSoonLabel }, citations };
      const sel = selectBorderSnapshot(ms);
      let matches: string[] | undefined;
      let fetchError: string | undefined;
      if (sel.available && a.entity) {
        const needle = normalizeText(a.entity);
        if (sel.source === 'historical-basemaps' && sel.snapshotYear !== null) {
          try {
            const feats = await ctx.borders.snapshot(sel.snapshotYear, 'low');
            matches = [
              ...new Set(
                feats
                  .map((f) => f.properties.name)
                  .filter((n) => normalizeText(n).includes(needle)),
              ),
            ].slice(0, 10);
          } catch {
            fetchError = 'Border dataset could not be loaded right now.';
          }
        } else {
          const c = findCountry(a.entity);
          matches = c ? [c.name] : [];
        }
      }
      return {
        ok: true,
        subject: sel.available ? `Borders in ${a.date}` : undefined,
        result: {
          ...sel,
          ...(matches ? { matching_polities: matches } : {}),
          ...(fetchError ? { fetch_error: fetchError } : {}),
        },
        citations,
      };
    }
    case 'get_frontline_at_date': {
      const a = parsed.data as { date: string; conflict_id?: string };
      const ms = parseIso(a.date);
      const lines = await ctx.repo.frontlinesAt(ms, a.conflict_id);
      // Fronts of past wars, reconstructed for this moment from when places changed hands.
      const fronts = frontBriefs(ms, a.conflict_id).map(({ sources, ...f }) => ({
        ...f,
        sources: sources.slice(0, 3),
      }));
      // Countries held whole by another on this date (no front to draw): painted on the map.
      const occupations = occupationBriefs(ms, a.conflict_id);
      return {
        ok: true,
        subject:
          lines.length || fronts.length || occupations.length
            ? `Frontlines on ${a.date}`
            : undefined,
        result:
          lines.length === 0 && fronts.length === 0 && occupations.length === 0
            ? {
                available: false,
                reason:
                  'No front line or control line is loaded for this date. WorldLens does not invent frontlines.',
                // What exists, so another date or war can be offered.
                reconstructed_fronts_exist_for: frontTheatreList(a.conflict_id),
              }
            : {
                available: true,
                ...(occupations.length ? { occupations_in_force: occupations } : {}),
                ...(fronts.length
                  ? {
                      fronts,
                      fronts_note:
                        'These fronts are reconstructions, not surveyed lines: say "approximately" and name places, not exact courses.',
                    }
                  : {}),
                lines: lines.map((l) => ({
                  id: l.id,
                  name: l.name,
                  valid_from: l.validFrom,
                  valid_to: l.validTo,
                  certainty: l.certainty,
                  side_a: l.sideA,
                  side_b: l.sideB,
                  confidence: l.confidence,
                  source: l.source,
                })),
              },
        citations,
      };
    }
    case 'compare_dates': {
      const a = parsed.data as { date_a: string; date_b: string; region?: string };
      const side = async (iso: string) => {
        const ms = parseIso(iso);
        const list = await ctx.repo.listEvents({
          mode: 'historical',
          timeMs: ms,
          resolution: 'year',
          nowMs: ctx.nowMs,
          bbox: null,
          kinds: ['historical', 'news'],
          includeDemo: false,
          limit: 100,
        });
        const needle = a.region ? normalizeText(a.region) : null;
        const country = a.region ? findCountry(a.region) : null;
        const events = list.events
          .filter(
            (e) =>
              !needle ||
              normalizeText(`${e.title} ${e.location.name}`).includes(needle) ||
              (country && e.location.countryCode === country.iso3),
          )
          .slice(0, 6)
          .map(eventBrief);
        return { date: iso, year: yearOf(ms), events, borders: selectBorderSnapshot(ms) };
      };
      return {
        ok: true,
        subject: `${a.date_a} and ${a.date_b}`,
        result: { a: await side(a.date_a), b: await side(a.date_b) },
        citations,
      };
    }
    case 'compare_frontlines': {
      const a = parsed.data as { conflict_id: string; date_a: string; date_b: string };
      const [msA, msB] = [parseIso(a.date_a), parseIso(a.date_b)];
      const [la, lb] = await Promise.all([
        ctx.repo.frontlinesAt(msA, a.conflict_id),
        ctx.repo.frontlinesAt(msB, a.conflict_id),
      ]);
      const known = CONFLICTS.find((c) => c.id === a.conflict_id);
      // Reconstructed fronts: what changed hands between the two dates.
      const [dayA, dayB] = [dayNumber(msA), dayNumber(msB)];
      const fronts = FRONT_THEATRES.filter(
        (t) => t.conflictId === a.conflict_id && (theatreActive(t, dayA) || theatreActive(t, dayB)),
      ).map((t) => {
        const { toA, toB } = changesBetween(t, Math.min(dayA, dayB), Math.max(dayA, dayB));
        return {
          name: t.name,
          certainty: 'RECONSTRUCTED',
          [`taken_by_${t.sideA}`]: toA.slice(0, 120),
          [`taken_by_${t.sideB}`]: toB.slice(0, 120),
          places_that_changed_hands: toA.length + toB.length,
        };
      });
      const names = (list: typeof la, ms: number) => {
        const all = [
          ...list.map((l) => l.name),
          ...frontBriefs(ms, a.conflict_id).map((f) => `${f.name} (reconstructed)`),
        ];
        return all.length ? all : 'unavailable';
      };
      return {
        ok: true,
        subject:
          la.length || lb.length || fronts.length
            ? (known?.name ?? 'Frontline comparison')
            : undefined,
        result: {
          conflict: known?.name ?? a.conflict_id,
          a: names(la, msA),
          b: names(lb, msB),
          ...(fronts.length ? { fronts_between_the_dates: fronts } : {}),
          note: 'Reconstructed fronts are approximate. Dates can be uncertain and the line between places is interpolated. Ceasefire lines compare only where dated geometry exists for both dates.',
        },
        citations,
      };
    }
    case 'find_action_options': {
      const a = parsed.data as { budget_usd?: number; event_id?: string };
      const found = await findActionOptions(ctx, a.budget_usd, a.event_id);
      return {
        ok: true,
        result: {
          sandbox_notice:
            'All options are PayPal SANDBOX demonstrations. No real money is transferred and no real charity receives funds.',
          options: found.map(({ event, option }) => ({
            option_id: option.id,
            event_id: event.id,
            event_title: event.title,
            event_is_demo: event.isDemo,
            title: option.title,
            purpose: option.purpose,
            payee: option.beneficiary.name,
            payee_disclosure: option.beneficiary.disclosure,
            suggested_amounts_usd: option.suggestedAmounts.filter(
              (x) => a.budget_usd === undefined || x <= a.budget_usd,
            ),
            min_usd: option.minAmount,
            max_usd: option.maxAmount,
            informational_links: option.informationalLinks.map((l) => `${l.name}: ${l.url}`),
          })),
        },
        citations,
      };
    }
    case 'list_events': {
      const a = parsed.data as {
        date: string;
        span?: 'day' | 'month' | 'year' | 'decade';
        kind: 'news' | 'historical' | 'any';
        limit: number;
      };
      const ms = parseIso(a.date);
      if (isBeforeNavigable(ms))
        return {
          ok: false,
          result: {
            error: `${TEMPORAL_CONFIG.comingSoonLabel}. The earliest year is ${TEMPORAL_CONFIG.minNavigableYear}.`,
          },
          citations,
        };
      if (ms > ctx.nowMs)
        return { ok: false, result: { error: 'That date is in the future.' }, citations };
      const span =
        a.span ??
        (/^\d{4}-\d{2}-\d{2}/.test(a.date)
          ? 'day'
          : /^\d{4}-\d{2}$/.test(a.date)
            ? 'month'
            : 'year');
      const list = await ctx.repo.listEvents({
        mode: 'historical',
        timeMs: ms,
        resolution: span,
        nowMs: ctx.nowMs,
        bbox: null,
        kinds: a.kind === 'any' ? ['historical', 'news'] : [a.kind],
        includeDemo: false,
        limit: a.limit,
      });
      const period = periodAt(ms, span);
      const noNews = a.kind === 'news' && period.endMs <= NEWS_FROM_MS;
      return {
        ok: true,
        subject: list.events.length ? `Events in ${a.date}` : undefined,
        result: {
          period: { from: toIso(period.startMs), to: toIso(period.endMs), span },
          events: list.events.map(eventBrief),
          total: list.total,
          note:
            list.events.length > 0
              ? undefined
              : noNews
                ? 'News starts in 2000; before that WorldLens has historical events only.'
                : 'Nothing in WorldLens for this period.',
        },
        citations,
      };
    }
    case 'get_my_activity': {
      const a = parsed.data as { query?: string; kind: string; limit: number };
      if (!ctx.activity)
        return {
          ok: true,
          result: ctx.activityOff
            ? { signed_in: true, reading_history_off: true, items: [] }
            : { signed_in: false, items: [] },
          citations,
        };
      const q = a.query?.trim().toLowerCase();
      const items = (await ctx.activity(200))
        .filter((i) => a.kind === 'any' || i.kind === a.kind)
        .filter((i) => !q || activityLine(i).toLowerCase().includes(q))
        .slice(0, a.limit);
      return { ok: true, result: { signed_in: true, items: items.map(activityLine) }, citations };
    }
    case 'get_payment_status': {
      try {
        const rec = await ctx.payments.refresh((parsed.data as { payment_id: string }).payment_id);
        return {
          ok: true,
          result: {
            state: rec.state,
            amount: rec.amount,
            currency: rec.currency,
            environment: rec.environment,
            capture_id: rec.captureId,
            verified_by: 'PayPal Orders API (server-side GET)',
            success: rec.state === 'CAPTURED',
          },
          citations,
        };
      } catch (err) {
        return {
          ok: false,
          // Only our own, user-facing payment errors are passed on (to the model and the public
          // tool trace); anything else may be a driver message with internal details.
          result: {
            error:
              err instanceof PaymentError
                ? err.message
                : 'Payment status is unavailable right now. Do not assume the payment succeeded.',
          },
          citations,
        };
      }
    }
  }
}

/** Validate a client tool call and resolve it into a concrete action for the browser. */
export async function prepareClientAction(
  name: string,
  rawArgs: unknown,
  ctx: ToolContext,
): Promise<ToolOutcome> {
  if (!isClientTool(name))
    return { ok: false, result: { error: `Unknown tool ${name}` }, citations: [] };
  const parsed = clientToolSchemas[name].safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: `Invalid arguments: ${parsed.error.issues[0]?.message ?? 'invalid'}` },
      citations: [],
    };
  }
  const queued = (action: ClientAction, detail: Record<string, unknown> = {}): ToolOutcome => ({
    ok: true,
    result: { status: 'queued for the user’s globe', ...detail },
    citations: [],
    action,
  });
  switch (name) {
    case 'fly_to': {
      const a = parsed.data as {
        place?: string;
        lat?: number;
        lon?: number;
        altitude_km?: number;
        label?: string;
      };
      if (a.lat !== undefined && a.lon !== undefined) return queued({ tool: 'fly_to', args: a });
      const r = resolvePlace(a.place!);
      if (!r)
        return {
          ok: false,
          result: {
            error: `Unknown place "${a.place}". Try a country, city or sea name, or give coordinates.`,
          },
          citations: [],
        };
      return queued(
        {
          tool: 'fly_to',
          args: {
            lat: r.lat,
            lon: r.lon,
            altitude_km: a.altitude_km ?? r.altitudeM / 1000,
            label: a.label ?? r.name,
          },
        },
        { resolved: r.name },
      );
    }
    case 'set_time': {
      const a = parsed.data as {
        date: string;
        resolution?: 'century' | 'decade' | 'year' | 'month' | 'day' | 'hour';
      };
      const ms = parseIso(a.date);
      if (isBeforeNavigable(ms)) {
        return {
          ok: false,
          result: {
            error: `${TEMPORAL_CONFIG.comingSoonLabel}. The earliest navigable year is ${TEMPORAL_CONFIG.minNavigableYear}.`,
          },
          citations: [],
        };
      }
      if (ms > ctx.nowMs)
        return {
          ok: false,
          result: { error: 'Cannot navigate to the future. Use return_to_live for the present.' },
          citations: [],
        };
      return queued({ tool: 'set_time', args: a });
    }
    case 'return_to_live':
      return queued({ tool: 'return_to_live', args: {} });
    // Relative to the user's current view, applied in the browser (camera state lives there).
    case 'zoom':
      return queued({ tool: 'zoom', args: parsed.data as { direction: 'in' | 'out' } });
    case 'pan':
      return queued({ tool: 'pan', args: parsed.data as { direction: 'north' } });
    case 'set_view':
      return queued({ tool: 'set_view', args: parsed.data as { face_north?: boolean } });
    case 'highlight_region': {
      const a = parsed.data as { country: string };
      if (normalizeText(a.country) === 'none')
        return queued({ tool: 'highlight_region', args: { country: 'none' } });
      const c = findCountry(a.country);
      if (!c)
        return {
          ok: false,
          result: { error: `Unknown modern country "${a.country}"` },
          citations: [],
        };
      return queued({ tool: 'highlight_region', args: { country: c.iso3 } }, { resolved: c.name });
    }
    case 'highlight_place': {
      const a = parsed.data as { name: string; kind: PlaceGroup | 'any' };
      if (normalizeText(a.name) === 'none')
        return queued({ tool: 'highlight_place', args: { name: 'none', kind: 'any' } });
      return markPlace(a, ctx, queued);
    }
    case 'show_events':
      return queued({
        tool: 'show_events',
        args: parsed.data as ClientAction['args'],
      } as ClientAction);
    case 'toggle_layer':
      return queued({
        tool: 'toggle_layer',
        args: parsed.data as { layer: 'news'; enabled: boolean },
      });
    case 'open_event': {
      const a = parsed.data as { event_id: string };
      const e = await ctx.repo.getEvent(a.event_id, ctx.nowMs);
      if (!e) return { ok: false, result: { error: 'Event not found' }, citations: [] };
      return queued({ tool: 'open_event', args: a }, { title: e.title });
    }
    case 'set_display':
      return queued({ tool: 'set_display', args: parsed.data as { quality?: 'auto' } });
    // Countries of the day (OpenHistoricalMap) are matched in the browser, where their data is.
    case 'open_country':
      return queued({ tool: 'open_country', args: parsed.data as { name: string } });
    case 'set_ai_settings': {
      const a = parsed.data as {
        remember_chats?: boolean;
        read_history?: boolean;
        agent_mode?: boolean;
      };
      if ((a.remember_chats !== undefined || a.read_history !== undefined) && !ctx.signedIn)
        return {
          ok: false,
          result: {
            error:
              'The user is a guest: remembering chats and reading history are settings of an account. Offer to open the sign-in window (open_panel sign_in).',
          },
          citations: [],
        };
      return queued(
        { tool: 'set_ai_settings', args: a },
        a.agent_mode === false
          ? {
              note: 'After this answer you are in Chat mode: you answer but no longer operate the app. The user switches back with Agent at the top of the chat.',
            }
          : {},
      );
    }
    case 'open_panel': {
      const a = parsed.data as { panel: string; section?: string };
      if (a.section && a.panel !== 'account')
        return {
          ok: false,
          result: { error: 'section is for panel "account" only' },
          citations: [],
        };
      if (ACCOUNT_PANELS.has(a.panel) && !ctx.signedIn)
        return queued(
          { tool: 'open_panel', args: { panel: 'sign_in' } },
          {
            note: 'The user is a guest (not signed in), so the sign-in window opened instead: guests have no account settings, AI settings or history.',
          },
        );
      return queued(
        { tool: 'open_panel', args: a as { panel: 'account' } },
        a.panel === 'account'
          ? {
              note: 'Opened and pointed only. The user types, confirms or deletes anything there themselves: guide them step by step if they need it. Never ask for their password, a code or their email address.',
            }
          : {},
      );
    }
    case 'play_timeline': {
      const a = parsed.data as { playing: boolean; from?: string };
      if (a.from) {
        const ms = parseIso(a.from);
        if (isBeforeNavigable(ms) || ms > ctx.nowMs)
          return {
            ok: false,
            result: {
              error: `Start between ${TEMPORAL_CONFIG.minNavigableYear} and today.`,
            },
            citations: [],
          };
      }
      return queued(
        { tool: 'play_timeline', args: parsed.data as { playing: boolean } },
        a.playing ? { note: 'It plays until LIVE, or until the user pauses or takes over.' } : {},
      );
    }
    case 'open_take_action': {
      const a = parsed.data as { event_id: string; action_option_id: string; amount_usd?: number };
      const e = await ctx.repo.getEvent(a.event_id, ctx.nowMs);
      const options = e ? ctx.repo.actionOptions(e) : [];
      const opt = options.find((o) => o.id === a.action_option_id);
      if (!e || !opt)
        return {
          ok: false,
          result: { error: 'That action is not available for that event.' },
          citations: [],
        };
      const amount =
        a.amount_usd !== undefined
          ? Math.min(opt.maxAmount, Math.max(opt.minAmount, a.amount_usd))
          : undefined;
      return queued(
        {
          tool: 'open_take_action',
          args: { ...a, ...(amount !== undefined ? { amount_usd: amount } : {}) },
        },
        {
          note: 'Only the review screen was opened. The user must confirm and approve in PayPal; no payment has been made.',
        },
      );
    }
  }
  return { ok: false, result: { error: 'Unhandled tool' }, citations: [] };
}

export function isKnownTool(name: string): boolean {
  return isServerTool(name) || isClientTool(name);
}
