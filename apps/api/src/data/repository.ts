import { parseIso } from '@worldlens/shared';
import type {
  ActionOption,
  Article,
  BBox,
  EventKind,
  EventRelation,
  EventSummary,
  Frontline,
  Granularity,
  NewsSource,
  RelationDirection,
  Resolution,
  SearchResult,
  WorldEvent,
} from '@worldlens/shared';
import type { BuiltEvent } from '../pipeline/build-events';
import type { TimeWindow } from './search';

export interface ListEventsQuery {
  mode: 'live' | 'historical';
  timeMs: number;
  resolution: Resolution;
  nowMs: number;
  bbox: BBox | null;
  kinds: EventKind[];
  includeDemo: boolean;
  /** Wikidata battle layer (historical kind). Default: included. */
  includeBattles?: boolean;
  /** Show battle markers for the map day even when browsing a broader period. */
  frontDay?: boolean;
  limit: number;
}

export interface ListEventsResult {
  events: EventSummary[];
  total: number;
  truncated: boolean;
  window: { startMs: number; endMs: number };
  /** Finest date precision among events in the window — drives navigator resolution limits. */
  finestPrecision: Granularity | null;
}

export interface RelatedEvent {
  relation: EventRelation;
  /** 'out': the asked-for event is the relation's `from`; 'in': its `to` (relationLabel). */
  direction: RelationDirection;
  event: EventSummary;
}

export interface SearchOptions {
  limit: number;
  nowMs: number;
  includeDemo: boolean;
  window?: TimeWindow;
  /**
   * Also the news of the past (2000 to the live days, from Wikipedia) when the repository has
   * it, merged by score. Slower — it asks Wikipedia — so for the assistant; the search bar
   * shows them as their own group (searchPast).
   */
  includePast?: boolean;
}

export type NewsSamples = Map<string, { event: WorldEvent; articles: Article[] }>;

export interface PublisherPage {
  sourceId: string;
  offset: number;
  limit: number;
}

/** Match the database ordering for in-memory and archived coverage. */
export function publisherArticles(articles: Article[], page?: PublisherPage): Article[] {
  if (!page) return articles;
  return articles
    .filter((a) => a.sourceId === page.sourceId)
    .sort((a, b) => parseIso(b.publishedAt) - parseIso(a.publishedAt) || a.id.localeCompare(b.id))
    .slice(page.offset, page.offset + page.limit);
}

/** Read/write access to events. Implementations: in-memory (curated + demo + live cache), PostgreSQL (Neon). */
export interface EventRepository {
  readonly name: string;
  listEvents(q: ListEventsQuery): Promise<ListEventsResult>;
  getEvent(id: string, nowMs: number): Promise<WorldEvent | null>;
  getArticles(eventId: string, nowMs: number, page?: PublisherPage): Promise<Article[]>;
  /** Samples for news framing, keyed by the requested ID even when a story has merged. */
  getNewsSamples?(ids: string[], nowMs: number): Promise<NewsSamples>;
  /** Pass the event to include publishers beyond the article response limit. */
  getSources(ids: string[], eventId?: string): Promise<NewsSource[]>;
  getRelated(eventId: string, nowMs: number): Promise<RelatedEvent[]>;
  search(query: string, opts: SearchOptions): Promise<SearchResult[]>;
  /**
   * Only the news of the past matching a query, best first (the search bar's "News since 2000").
   * Absent when the repository has none; rejects when its source cannot be reached.
   */
  searchPast?(query: string, opts: SearchOptions): Promise<SearchResult[]>;
  /** Load the live news another instance stored (database repositories only). */
  hydrateLive?(nowMs: number): Promise<void>;
  /** When any instance last stored live news (database repositories only). */
  latestIngestionMs?(nowMs: number): Promise<number | null>;
  /**
   * How many records the timeline lists in each of `bins` equal slices of [from, to): each
   * counts where the periods of `resolution` (the track's) first list it — see `listedSpan`.
   * Without a resolution, at its start.
   */
  density(fromMs: number, toMs: number, bins: number, resolution?: Resolution): Promise<number[]>;
  actionOptions(event: WorldEvent): ActionOption[];
  actionOption(id: string): ActionOption | null;
  frontlinesAt(dateMs: number, conflictId?: string): Promise<Frontline[]>;
  frontlinesFor(conflictId: string): Promise<Frontline[]>;
  replaceLiveNews(events: BuiltEvent[], nowMs: number): Promise<void>;
  liveNewsStatus(): { count: number; lastIngestedAt: string | null };
}

/** Batch when available. A missing story or an unavailable article feed must not take
 * other stories out of the batch. The title is usable even when no articles are available. */
export async function getNewsSamples(
  repo: EventRepository,
  ids: string[],
  nowMs: number,
): Promise<NewsSamples> {
  const unique = [...new Set(ids)];
  const samples: NewsSamples = new Map();
  if (!unique.length) return samples;
  if (repo.getNewsSamples) return repo.getNewsSamples(unique, nowMs);
  await Promise.all(
    unique.map(async (id) => {
      const event = await repo.getEvent(id, nowMs).catch(() => null);
      if (!event || event.kind !== 'news' || event.isDemo) return;
      const articles = await repo.getArticles(event.id, nowMs).catch(() => []);
      samples.set(id, { event, articles });
    }),
  );
  return samples;
}

/** Level-of-detail filter: coarse resolutions only show more important events. */
export function minImportanceFor(resolution: Resolution): number {
  switch (resolution) {
    case 'century':
      return 4;
    case 'decade':
      return 3;
    default:
      return 1;
  }
}
