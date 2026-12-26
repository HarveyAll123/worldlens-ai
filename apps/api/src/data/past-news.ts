/**
 * Adds the news of the past — 2000 up to the live window, from Wikipedia
 * (providers/wikipedia-news.ts) — to an events repository: listed for the timeline's period,
 * opened by id with their articles and outlets. Before 2000 the timeline shows history only.
 */
import {
  bboxContains,
  finestOf,
  parseIso,
  type ActionOption,
  type Article,
  type EventSummary,
  type NewsSource,
  type Resolution,
  type SearchResult,
  type WorldEvent,
} from '@worldlens/shared';
import type { BuiltEvent } from '../pipeline/build-events';
import type { ProviderHealth } from '../providers/health';
import { GDELT_FILES_WINDOW_HOURS } from '../providers/gdelt-files';
import type { PastEvent, WikipediaNewsProvider } from '../providers/wikipedia-news';
import { toSummary } from './memory-repository';
import { publisherSpectrum } from './publishers';
import {
  getNewsSamples,
  minImportanceFor,
  publisherArticles,
  type EventRepository,
  type ListEventsQuery,
  type ListEventsResult,
  type NewsSamples,
  type PublisherPage,
  type RelatedEvent,
  type SearchOptions,
} from './repository';
import { SearchIndex } from './search';

const HOUR = 3_600_000;
/**
 * The news of the past runs up to a day ago, where the live news reads GDELT from: stored live
 * news has gaps for any day ingestion was not running (it never reads further back), so
 * Wikipedia covers every day before that. The two may overlap on the last day or so.
 */
export const PAST_NEWS_LAG_MS = GDELT_FILES_WINDOW_HOURS * HOUR;
const isPast = (id: string) => id.startsWith('wnews-');

export class WithPastNews implements EventRepository {
  readonly name: string;

  constructor(
    private readonly inner: EventRepository,
    private readonly past: WikipediaNewsProvider,
    private readonly health?: ProviderHealth,
  ) {
    this.name = inner.name;
  }

  /** Use the results already returned by Wikipedia, even if their pages have since been
   * evicted from the provider's cache. One lookup for registered or imported profiles covers
   * all the visible stories. A reference without a news outlet contributes no rating. */
  private async addPastSpectra(items: (EventSummary | SearchResult)[], past: PastEvent[]) {
    const visible = new Map(
      items.filter((i) => i.politicalRelevance && isPast(i.id)).map((i) => [i.id, i]),
    );
    if (!visible.size) return;
    const shown = past.filter((p) => visible.has(p.event.id));
    const ids = new Set(shown.flatMap((p) => p.sources.map((s) => s.id)));
    const known = ids.size ? await this.inner.getSources([...ids]) : [];
    const byId = new Map(known.map((s) => [s.id, s]));
    for (const { event, sources } of shown) {
      visible.get(event.id)!.publisherSpectrum = publisherSpectrum(
        sources.map((s) => byId.get(s.id) ?? s),
      );
    }
  }

  async listEvents(q: ListEventsQuery): Promise<ListEventsResult> {
    const base = await this.inner.listEvents(q);
    if (q.mode !== 'historical' || !q.kinds.includes('news')) return base;
    // Up to where live news takes over.
    const until = q.nowMs - PAST_NEWS_LAG_MS;
    let past;
    try {
      past = await this.past.eventsIn(base.window, until);
      if (past.length) this.health?.ok('wikipedia');
    } catch (err) {
      this.health?.fail('wikipedia', err);
      return base;
    }
    const min = minImportanceFor(q.resolution);
    const known = new Set(base.events.map((e) => e.id));
    const extra = past
      .map((p) => p.event)
      .filter(
        (e) =>
          !known.has(e.id) &&
          e.importance >= min &&
          (!q.bbox || bboxContains(q.bbox, e.location.lat, e.location.lon)),
      )
      .map(toSummary);
    if (extra.length === 0) return base;
    const merged = [...base.events, ...extra].sort(
      (a, b) => b.importance - a.importance || parseIso(b.time.start) - parseIso(a.time.start),
    );
    const events = merged.slice(0, q.limit);
    await this.addPastSpectra(events, past);
    return {
      ...base,
      events,
      total: base.total + extra.length,
      truncated: base.truncated || merged.length > q.limit,
      finestPrecision: finestOf(merged.map((e) => e.time.precision)),
    };
  }

  async getEvent(id: string, nowMs: number): Promise<WorldEvent | null> {
    if (!isPast(id)) return this.inner.getEvent(id, nowMs);
    return (await this.past.find(id).catch(() => null))?.event ?? null;
  }

  async getArticles(eventId: string, nowMs: number, page?: PublisherPage): Promise<Article[]> {
    if (!isPast(eventId)) return this.inner.getArticles(eventId, nowMs, page);
    return publisherArticles(
      (await this.past.find(eventId).catch(() => null))?.articles ?? [],
      page,
    );
  }

  async getNewsSamples(ids: string[], nowMs: number): Promise<NewsSamples> {
    const unique = [...new Set(ids)];
    // A cached Wikipedia page already has the event and citations together.
    const [samples, archived] = await Promise.all([
      getNewsSamples(
        this.inner,
        unique.filter((id) => !isPast(id)),
        nowMs,
      ),
      Promise.all(unique.filter(isPast).map((id) => this.past.find(id).catch(() => null))),
    ]);
    for (const item of archived) {
      if (!item || item.event.kind !== 'news' || item.event.isDemo) continue;
      samples.set(item.event.id, { event: item.event, articles: item.articles });
    }
    return samples;
  }

  async getSources(ids: string[], eventId?: string): Promise<NewsSource[]> {
    if (eventId && isPast(eventId)) {
      // Some archive citations identify the publisher but have no link safe to expose.
      const record = await this.past.find(eventId).catch(() => null);
      if (record) {
        const all = new Map(record.sources.map((s) => [s.id, s]));
        const wanted = new Set([...ids, ...all.keys()]);
        for (const s of await this.inner.getSources([...wanted])) all.set(s.id, s);
        return [...all.values()];
      }
    }
    const known = await this.inner.getSources(ids, eventId);
    const have = new Set(known.map((s) => s.id));
    return [...known, ...this.past.sourcesById(ids.filter((i) => !have.has(i)))];
  }

  getRelated(eventId: string, nowMs: number): Promise<RelatedEvent[]> {
    return isPast(eventId) ? Promise.resolve([]) : this.inner.getRelated(eventId, nowMs);
  }

  /**
   * The news of the past matching a query, best first: Wikipedia finds the candidates (the days
   * whose Current events page mentions it; 2000–2002 from the year articles), ranked here with
   * the same scoring as every other search. Rejects when Wikipedia cannot be reached.
   */
  async searchPast(query: string, opts: SearchOptions): Promise<SearchResult[]> {
    const until = opts.nowMs - PAST_NEWS_LAG_MS;
    let past: PastEvent[];
    try {
      past = await this.past.matching(query, {
        untilMs: until,
        ...(opts.window ? { window: opts.window } : {}),
      });
    } catch (err) {
      this.health?.fail('wikipedia', err);
      throw err;
    }
    if (past.length === 0) return [];
    this.health?.ok('wikipedia');
    // Reference titles help find a story, but don't change its subject for the spectrum.
    const index = new SearchIndex();
    index.setEvents(
      past.map(({ event }) => event),
      true,
    );
    const results = index
      .search(query, {
        limit: opts.limit,
        includeDemo: false,
        ...(opts.window ? { window: opts.window } : {}),
      })
      .filter((r) => r.type === 'NEWS');
    await this.addPastSpectra(results, past);
    return results;
  }

  /** With `includePast` (the assistant's searches), the news of the past too, merged by score. */
  async search(query: string, opts: SearchOptions): Promise<SearchResult[]> {
    if (!opts.includePast) return this.inner.search(query, opts);
    const [base, past] = await Promise.all([
      this.inner.search(query, opts),
      this.searchPast(query, opts).catch((): SearchResult[] => []),
    ]);
    if (past.length === 0) return base;
    const known = new Set(base.map((r) => r.eventId ?? r.id));
    const extra = past.filter((r) => !known.has(r.id));
    return [...base, ...extra].sort((a, b) => b.score - a.score).slice(0, opts.limit);
  }

  density(fromMs: number, toMs: number, bins: number, resolution?: Resolution): Promise<number[]> {
    return this.inner.density(fromMs, toMs, bins, resolution);
  }

  /** News of the past offers no donation: Take Action is for what is happening now. */
  actionOptions(event: WorldEvent): ActionOption[] {
    return isPast(event.id) ? [] : this.inner.actionOptions(event);
  }

  actionOption(id: string): ActionOption | null {
    return this.inner.actionOption(id);
  }

  frontlinesAt(dateMs: number, conflictId?: string) {
    return this.inner.frontlinesAt(dateMs, conflictId);
  }

  frontlinesFor(conflictId: string) {
    return this.inner.frontlinesFor(conflictId);
  }

  hydrateLive(nowMs: number): Promise<void> {
    return this.inner.hydrateLive?.(nowMs) ?? Promise.resolve();
  }

  latestIngestionMs(nowMs: number): Promise<number | null> {
    return this.inner.latestIngestionMs?.(nowMs) ?? Promise.resolve(null);
  }

  replaceLiveNews(events: BuiltEvent[], nowMs: number): Promise<void> {
    return this.inner.replaceLiveNews(events, nowMs);
  }

  liveNewsStatus() {
    return this.inner.liveNewsStatus();
  }

  /** The Postgres repository records ingestion runs; others do not. */
  async recordIngestionRun(run: unknown): Promise<void> {
    const rec = this.inner as unknown as { recordIngestionRun?: (r: unknown) => Promise<void> };
    await rec.recordIngestionRun?.(run);
  }
}
