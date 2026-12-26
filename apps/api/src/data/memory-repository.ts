/**
 * In-memory repository: curated history + labelled demo scenarios + the latest live-news
 * ingestion held in this isolate. Used when no database is configured and as the
 * always-available fallback when it is (curated history is shipped with the code).
 */
import {
  battlesOnDay,
  battleAliases,
  coveragePublishers,
  isBattleMarker,
  floorTo,
  inPeriod,
  intersects,
  isPoliticallyRelevant,
  listedSpan,
  parseIso,
  periodAt,
  TEMPORAL_CONFIG,
  bboxContains,
  finestOf,
  temporalSpan,
  type ActionOption,
  type Article,
  type EventSummary,
  type Frontline,
  type NewsSource,
  type Resolution,
  type SearchResult,
  type WorldEvent,
} from '@worldlens/shared';
import {
  ACTION_OPTIONS,
  ACTIONABLE_CATEGORIES,
  BATTLE_EVENTS,
  FRONTLINES,
  HISTORICAL_EVENTS,
  NEWS_SOURCES,
  RELATIONS,
  buildDemoNews,
  isBattleLayerEvent,
  type DemoNews,
} from '@worldlens/shared/data';
import type { BuiltEvent } from '../pipeline/build-events';
import { continueStories, priorOf, type Continuity, type PriorEvent } from '../pipeline/continuity';
import { publisherSpectrum } from './publishers';
import {
  minImportanceFor,
  publisherArticles,
  type EventRepository,
  type ListEventsQuery,
  type ListEventsResult,
  type PublisherPage,
  type RelatedEvent,
} from './repository';
import { SearchIndex, type TimeWindow } from './search';

const HOUR = 3_600_000;
const listedBattles = BATTLE_EVENTS.filter((e) => !battleAliases.has(e.id));

export function toSummary(e: WorldEvent): EventSummary {
  return {
    id: e.id,
    kind: e.kind,
    isDemo: e.isDemo,
    title: e.title,
    category: e.category,
    ...(e.kind === 'news' && { politicalRelevance: isPoliticallyRelevant(e) }),
    time: e.time,
    location: e.location,
    importance: e.importance,
    confidence: e.confidence,
    articleCount: e.articleCount,
    sourceCount: e.sourceCount,
    hasTakeAction: e.hasTakeAction,
  };
}

export class MemoryRepository implements EventRepository {
  readonly name: string = 'memory';
  private demo: { builtAtHour: number; data: DemoNews } | null = null;
  private live = new Map<string, BuiltEvent>();
  /** Ids of live events merged into another (the same story), and where they went. */
  private mergedLive = new Map<string, { into: string; atMs: number }>();
  private lastIngestedAt: string | null = null;
  private sources = new Map<string, NewsSource>(NEWS_SOURCES.map((s) => [s.id, s]));
  private index = new SearchIndex();
  private indexBuiltForHour = -1;
  private indexLiveVersion = -1;
  private liveVersion = 0;

  /** Demo timestamps are relative to "now"; rebuild hourly so they stay in the LIVE window. */
  private demoData(nowMs: number): DemoNews {
    const hour = Math.floor(nowMs / HOUR);
    if (!this.demo || this.demo.builtAtHour !== hour)
      this.demo = { builtAtHour: hour, data: buildDemoNews(nowMs) };
    return this.demo.data;
  }

  private allEvents(nowMs: number): WorldEvent[] {
    return [
      ...HISTORICAL_EVENTS,
      ...listedBattles,
      ...this.demoData(nowMs).events,
      ...[...this.live.values()].map((b) => b.event),
    ];
  }

  private ensureIndex(nowMs: number): void {
    const hour = Math.floor(nowMs / HOUR);
    if (hour !== this.indexBuiltForHour || this.indexLiveVersion !== this.liveVersion) {
      this.index.setEvents(this.allEvents(nowMs));
      this.indexBuiltForHour = hour;
      this.indexLiveVersion = this.liveVersion;
    }
  }

  /** Only annotate new response objects, never the events shared with the search index. */
  private addSpectra(items: (EventSummary | SearchResult)[], nowMs: number): void {
    for (const item of items) {
      if (!item.politicalRelevance) continue;
      const articles = item.isDemo
        ? (this.demoData(nowMs).articles.get(item.id) ?? [])
        : (this.live.get(item.id)?.articles ?? []);
      const ids = new Set(articles.map((a) => a.sourceId));
      const sources: NewsSource[] = [];
      for (const id of ids) {
        const source = this.sources.get(id);
        if (source) sources.push(source);
      }
      item.publisherSpectrum = publisherSpectrum(
        coveragePublishers({ sources, articles, isDemo: item.isDemo }),
      );
    }
  }

  async listEvents(q: ListEventsQuery): Promise<ListEventsResult> {
    const window =
      q.mode === 'live'
        ? { startMs: q.nowMs - TEMPORAL_CONFIG.liveWindowHours * HOUR, endMs: q.nowMs + HOUR }
        : periodAt(q.timeMs, q.resolution);
    const minImportance = q.mode === 'live' ? 1 : minImportanceFor(q.resolution);
    // A period of the timeline lists a record only where its date says it was: a battle known
    // only to the year is not on each day of that year (inPeriod). The LIVE window is the last
    // hours of news, not a calendar period.
    const inWindow =
      q.mode === 'live'
        ? (e: WorldEvent) => intersects(temporalSpan(e.time), window)
        : (e: WorldEvent) => inPeriod(e.time, window, q.resolution);
    const battleDay = q.frontDay && q.mode === 'historical' ? battlesOnDay(q.timeMs) : null;
    const matches: WorldEvent[] = [];
    for (const e of this.allEvents(q.nowMs)) {
      if (!q.kinds.includes(e.kind)) continue;
      if (e.isDemo && !q.includeDemo) continue;
      if (q.includeBattles === false && isBattleLayerEvent(e)) continue;
      // Apply this before sorting and limiting, so later battles in the same year
      // cannot crowd out a battle actually in progress on the map.
      if (battleDay && isBattleMarker(e.id)) {
        if (!battleDay(e)) continue;
      } else if (e.importance < minImportance || !inWindow(e)) continue;
      if (q.bbox && !bboxContains(q.bbox, e.location.lat, e.location.lon)) continue;
      matches.push(e);
    }
    matches.sort(
      (a, b) => b.importance - a.importance || parseIso(b.time.start) - parseIso(a.time.start),
    );
    const events = matches.slice(0, q.limit).map(toSummary);
    this.addSpectra(events, q.nowMs);
    return {
      events,
      total: matches.length,
      truncated: matches.length > q.limit,
      window,
      finestPrecision: finestOf(matches.map((e) => e.time.precision)),
    };
  }

  async getEvent(id: string, nowMs: number): Promise<WorldEvent | null> {
    const live = this.live.get(this.resolveLiveId(id))?.event;
    if (live) return this.withActions(live);
    const target = battleAliases.get(id) ?? id;
    const e = this.allEvents(nowMs).find((x) => x.id === target) ?? null;
    return e ? this.withActions(e) : null;
  }

  private withActions(e: WorldEvent): WorldEvent {
    return { ...e, hasTakeAction: this.actionOptions(e).length > 0 };
  }

  async getArticles(eventId: string, nowMs: number, page?: PublisherPage): Promise<Article[]> {
    const live = this.live.get(this.resolveLiveId(eventId));
    return publisherArticles(
      live?.articles ?? this.demoData(nowMs).articles.get(eventId) ?? [],
      page,
    );
  }

  async getSources(ids: string[]): Promise<NewsSource[]> {
    const out: NewsSource[] = [];
    for (const id of new Set(ids)) {
      const s = this.sources.get(id);
      if (s) out.push(s);
    }
    return out;
  }

  async getRelated(eventId: string, nowMs: number): Promise<RelatedEvent[]> {
    const all = new Map(this.allEvents(nowMs).map((e) => [e.id, e]));
    const out: RelatedEvent[] = [];
    for (const relation of RELATIONS) {
      if (relation.fromId === eventId) {
        const ev = all.get(relation.toId);
        if (ev) out.push({ relation, direction: 'out', event: toSummary(ev) });
      } else if (relation.toId === eventId) {
        const ev = all.get(relation.fromId);
        if (ev) out.push({ relation, direction: 'in', event: toSummary(ev) });
      }
    }
    this.addSpectra(
      out.map((r) => r.event),
      nowMs,
    );
    // Newest first, back from NOW to THEN: on a historical event's card the later events
    // linked to it (labelled from its side, relationLabel) come before its earlier context.
    return out.sort((a, b) => parseIso(b.event.time.start) - parseIso(a.event.time.start));
  }

  async search(
    query: string,
    opts: { limit: number; nowMs: number; includeDemo: boolean; window?: TimeWindow },
  ): Promise<SearchResult[]> {
    this.ensureIndex(opts.nowMs);
    const results = this.index.search(query, opts);
    this.addSpectra(results, opts.nowMs);
    return results;
  }

  async density(
    fromMs: number,
    toMs: number,
    bins: number,
    resolution: Resolution = 'century',
  ): Promise<number[]> {
    const counts = new Array<number>(bins).fill(0);
    const width = (toMs - fromMs) / bins;
    if (width <= 0) return counts;
    // A record counts where the track's periods first list it (listedSpan, the test of
    // inPeriod): a siege known only as "1815" on the year track, but on no month or day
    // track, where 1815 lists it nowhere; 1 January used to get its bar. A war of "1812 –
    // 1815" counts on 1 January 1813 of a day track, the first day that lists it.
    const add = (e: WorldEvent, weight: number) => {
      const t = listedSpan(e.time, resolution)?.startMs;
      if (t === undefined || t < fromMs || t >= toMs) return;
      counts[Math.min(bins - 1, Math.floor((t - fromMs) / width))]! += weight;
    };
    for (const e of HISTORICAL_EVENTS) add(e, e.importance >= 4 ? 2 : 1);
    // Only the better-known Wikidata battles, so thousands of minor ones do not swamp the
    // curated timeline.
    for (const e of listedBattles) if (e.importance >= 3) add(e, 1);
    return counts;
  }

  actionOptions(event: WorldEvent): ActionOption[] {
    if (!ACTIONABLE_CATEGORIES.has(event.category)) return [];
    return ACTION_OPTIONS.filter((o) =>
      event.isDemo
        ? o.eventIds.includes(event.id)
        : event.kind === 'news' &&
          event.confidence >= 0.5 &&
          o.appliesToLiveCategories.includes(event.category),
    );
  }

  actionOption(id: string): ActionOption | null {
    return ACTION_OPTIONS.find((o) => o.id === id) ?? null;
  }

  async frontlinesAt(dateMs: number, conflictId?: string): Promise<Frontline[]> {
    return FRONTLINES.filter((f) => {
      if (conflictId && f.conflictId !== conflictId) return false;
      const from = floorTo(parseIso(f.validFrom), f.datePrecision);
      const to = f.validTo ? parseIso(f.validTo) : Number.POSITIVE_INFINITY;
      // The 38th parallel gives way to the war front at the start of the invasion day.
      return dateMs >= from && dateMs < to;
    });
  }

  async frontlinesFor(conflictId: string): Promise<Frontline[]> {
    return FRONTLINES.filter((f) => f.conflictId === conflictId);
  }

  async replaceLiveNews(events: BuiltEvent[], nowMs: number): Promise<void> {
    this.applyLiveNews(continueStories(events, this.livePriors(nowMs)), nowMs);
  }

  /** Live events of earlier runs, inside the live window: what a new run may continue. */
  livePriors(nowMs: number): PriorEvent[] {
    this.pruneLive(nowMs);
    return [...this.live.values()].map(priorOf);
  }

  /**
   * Stores a run's events once matched to earlier ones (continueStories): newest ingestion wins
   * for an id, and an event merged into another leaves while its id leads on to that one.
   */
  applyLiveNews(run: Continuity, nowMs: number): void {
    this.pruneLive(nowMs);
    for (const [id, into] of run.mergedInto) {
      this.live.delete(id);
      this.mergedLive.set(id, { into, atMs: nowMs });
    }
    for (const b of run.events) {
      this.mergedLive.delete(b.event.id);
      this.live.set(b.event.id, b);
      for (const s of b.sources) if (!this.sources.has(s.id)) this.sources.set(s.id, s);
    }
    this.lastIngestedAt = new Date(nowMs).toISOString();
    this.liveVersion++;
  }

  /**
   * Live events another instance stored (the database: the Worker's cron runs elsewhere), so
   * this instance's search finds them. Only where it has none of its own — its own carry their
   * articles and continuity — and none replaced. Events the database has merged into another
   * since (`merged`: by another instance's run, or the tidy-up of stored copies) leave, as they
   * left the listings, or search would show one story twice; the database leads their ids on.
   */
  adoptStoredLive(
    events: WorldEvent[],
    nowMs: number,
    merged: ReadonlySet<string> = new Set(),
  ): number {
    this.pruneLive(nowMs);
    let changed = 0;
    for (const id of merged) if (this.live.delete(id)) changed++;
    for (const event of events) {
      if (this.live.has(event.id) || this.mergedLive.has(event.id)) continue;
      this.live.set(event.id, { event, articles: [], sources: [] });
      changed++;
    }
    if (changed) this.liveVersion++;
    return changed;
  }

  /** The id a live event goes by now: a merged event's id leads to the event it joined. */
  resolveLiveId(id: string): string {
    let current = id;
    for (let hop = 0; hop < 8; hop++) {
      const next = this.mergedLive.get(current)?.into;
      if (!next) break;
      current = next;
    }
    return current;
  }

  /** Keep only events (and merged ids) inside the live window. */
  private pruneLive(nowMs: number): void {
    const cutoff = nowMs - TEMPORAL_CONFIG.liveWindowHours * HOUR;
    for (const [id, b] of this.live)
      if (parseIso(b.event.updatedAt ?? b.event.time.start) < cutoff) this.live.delete(id);
    for (const [id, m] of this.mergedLive) if (m.atMs < cutoff) this.mergedLive.delete(id);
  }

  liveNewsStatus(): { count: number; lastIngestedAt: string | null } {
    return { count: this.live.size, lastIngestedAt: this.lastIngestedAt };
  }
}
