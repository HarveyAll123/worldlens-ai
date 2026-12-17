/**
 * The PostgreSQL repository's story continuity, against a fake SQL client (no database): which
 * statements it sends and how it reads merged events. postgres.integration.test.ts runs the same
 * SQL against PostgreSQL + PostGIS (`pnpm test:db`).
 */
import { describe, expect, it } from 'vitest';
import type { PlaceHint } from '../providers/gdelt';
import { ProviderHealth } from '../providers/health';
import { CONGRESS, copy, DC, ingestWindow, MIN, NOW, publisherOf } from '../testing/stories';
import { MemoryRepository } from './memory-repository';
import { eventToRow, PostgresNewsRepository } from './postgres';
import type { ListEventsQuery } from './repository';
import type { SqlClient, SqlQuery } from './sql';

/** Answers queries from `rows`; records every query and transaction statement. */
class FakeDb implements SqlClient {
  readonly kind = 'node-postgres' as const;
  readonly queries: SqlQuery[] = [];
  readonly transactions: SqlQuery[][] = [];
  constructor(private readonly rows: (text: string, params: unknown[]) => unknown[]) {}
  async query<T>(text: string, params: unknown[] = []): Promise<T[]> {
    this.queries.push({ text, params });
    return this.rows(text, params) as T[];
  }
  async transaction(queries: SqlQuery[]): Promise<void> {
    this.transactions.push(queries);
  }
  /** The JSON rows a transaction statement wrote. */
  written(table: string): Array<Record<string, unknown>> {
    const q = this.transactions.flat().find((t) => t.text.includes(`insert into ${table} `));
    return JSON.parse(q!.params![0] as string);
  }
}

/** The statement marking events merged (the lookup mentions mergedInto too). */
const isMergeMark = (q: SqlQuery) => q.text.trimStart().startsWith('update events');

function repoOn(db: FakeDb) {
  const health = new ProviderHealth();
  health.register('database', true);
  return { repo: new PostgresNewsRepository(new MemoryRepository(), db, health), health };
}

/** A row of PRIOR_NEWS: a stored event and all its articles. */
const storedCopy = (id: string, articleIds: string[], startMs: number) => ({
  id,
  title: CONGRESS,
  time_start: new Date(startMs),
  time_end: new Date(NOW - 10 * MIN),
  lat: DC.lat,
  lon: DC.lon,
  location_precision: 'city',
  country_code: 'USA',
  article_ids: articleIds,
  source_ids: articleIds.map(publisherOf),
});

const live: ListEventsQuery = {
  mode: 'live',
  timeMs: NOW,
  resolution: 'day',
  nowMs: NOW,
  bbox: null,
  kinds: ['news'],
  includeDemo: false,
  limit: 100,
};

describe('PostgreSQL repository: one event per story', () => {
  it('continues the stored copy, links its stored articles, then marks the other copy merged', async () => {
    const [story] = await ingestWindow([
      copy('apnews.com', 30),
      copy('wtop.com', 20),
      copy('kxan.com', 10),
    ]);
    const db = new FakeDb((text) =>
      text.includes('lower(e.title) = any')
        ? [
            storedCopy(
              'news-stored-first',
              ['art-apnews.com-30', 'art-gone.com-900'],
              NOW - 900 * MIN,
            ),
            storedCopy('news-stored-again', ['art-wtop.com-20'], NOW - 20 * MIN),
          ]
        : [],
    );
    const { repo, health } = repoOn(db);
    await repo.replaceLiveNews([story!], NOW);
    expect(health.get('database').state).toBe('ok');

    // The lookup asked for this run's articles and headline.
    const lookup = db.queries.find((q) => q.text.includes('lower(e.title) = any'))!;
    expect(lookup.params![0]).toEqual(
      expect.arrayContaining(['art-apnews.com-30', 'art-wtop.com-20', 'art-kxan.com-10']),
    );
    expect(lookup.params![1]).toEqual([CONGRESS.toLowerCase()]);

    const [event] = db.written('events');
    expect(event).toMatchObject({ id: 'news-stored-first', article_count: 4, source_count: 4 });
    expect(event!.time_start).toBe(new Date(NOW - 900 * MIN).toISOString().replace('.000', ''));
    expect(db.written('event_articles')).toContainEqual({
      event_id: 'news-stored-first',
      article_id: 'art-gone.com-900',
    });
    // Marked after the transaction, in a statement of its own.
    const mark = db.queries.find(isMergeMark)!;
    expect(db.queries.indexOf(mark)).toBe(db.queries.length - 1);
    expect(JSON.parse(mark.params![0] as string)).toEqual([
      { id: 'news-stored-again', into_id: 'news-stored-first' },
    ]);
    // This isolate answers for the merged id too.
    expect((await repo.getEvent('news-stored-again', NOW))?.id).toBe('news-stored-first');
  });

  it('also looks up stored stories of the run’s earthquakes, and continues one worded otherwise', async () => {
    const mexico: PlaceHint = { name: 'Mexico', lat: 23.92, lon: -102.29, precision: 'country' };
    const [story] = await ingestWindow([
      copy('apnews.com', 345, '6.8-magnitude earthquake strikes southern Mexico', mexico),
      copy('reuters.com', 300, 'Magnitude 6.8 earthquake hits southern Mexico', mexico),
    ]);
    // Stored by a run before a restart: no article in common, another headline.
    const stored = {
      ...storedCopy('news-f96cba08b11575', ['art-x.com-1', 'art-y.com-2'], NOW - 600 * MIN),
      title: 'Powerful Magnitude 6.8 Earthquake Rocks Mexico',
      time_end: new Date(NOW - 345 * MIN),
      lat: mexico.lat,
      lon: mexico.lon,
      location_precision: 'country',
      country_code: 'MEX',
      location_name: 'Mexico',
    };
    const db = new FakeDb((text) => (text.includes('lower(e.title) = any') ? [stored] : []));
    await repoOn(db).repo.replaceLiveNews([story!], NOW);
    const lookup = db.queries.find((q) => q.text.includes('lower(e.title) = any'))!;
    const magnitude = new RegExp(lookup.params![3] as string);
    expect(magnitude.test(stored.title)).toBe(true);
    expect(magnitude.test('M5.0 earthquake strikes near Tiquisate, Guatemala')).toBe(false);
    expect(db.written('events').map((e) => e.id)).toEqual(['news-f96cba08b11575']);

    // A run without an earthquake does not ask.
    const [congress] = await ingestWindow([copy('kxan.com', 10)]);
    const other = new FakeDb(() => []);
    await repoOn(other).repo.replaceLiveNews([congress!], NOW);
    expect(other.queries[0]!.params![3]).toBeNull();
  });

  it('marks nothing when the stories are new', async () => {
    const [story] = await ingestWindow([copy('kxan.com', 10)]);
    const db = new FakeDb(() => []);
    await repoOn(db).repo.replaceLiveNews([story!], NOW);
    expect(db.written('events').map((e) => e.id)).toEqual([story!.event.id]);
    expect(db.queries.some(isMergeMark)).toBe(false);
  });

  it('lists no merged copies, and a merged id leads to the event that carries the story', async () => {
    const [story] = await ingestWindow([copy('kxan.com', 10)]);
    const kept = eventToRow(story!.event, NOW);
    const merged = {
      ...kept,
      id: 'news-merged-copy',
      provenance: { ...kept.provenance, mergedInto: kept.id },
    };
    const db = new FakeDb((text, params) => {
      if (text.includes('events_in_window')) return [kept, merged];
      if (text.includes('event_by_id')) return [kept, merged].filter((r) => r.id === params[0]);
      return [];
    });
    const { repo } = repoOn(db);
    expect((await repo.listEvents(live)).events.map((e) => e.id)).toEqual([kept.id]);
    // A little over the limit is asked for, as merged rows are skipped.
    const listing = db.queries.find((q) => q.text.includes('events_in_window'))!;
    expect(listing.params![8]).toBe(125);
    const e = await repo.getEvent('news-merged-copy', NOW);
    expect(e?.id).toBe(kept.id);
    expect(e?.provenance.mergedInto).toBeUndefined();
  });
});

describe('PostgreSQL repository: tidying up copies stored earlier', () => {
  const isStoredNews = (text: string) =>
    text.includes('order by e.id') && !text.includes('tstzrange');

  it('merges them into the copy with the most articles, which adds up their coverage', async () => {
    const db = new FakeDb((text) =>
      isStoredNews(text)
        ? [
            storedCopy(
              'news-kept',
              ['art-apnews.com-30', 'art-wtop.com-20', 'art-kxan.com-10'],
              NOW - 30 * MIN,
            ),
            storedCopy('news-copy', ['art-wtop.com-20', 'art-wral.com-150'], NOW - 150 * MIN),
          ]
        : [],
    );
    expect(await repoOn(db).repo.mergeStoredCopies()).toEqual({ stories: 1, merged: 1 });
    const [statements] = db.transactions;
    const json = (i: number) => JSON.parse(statements![i]!.params![0] as string);
    expect(statements![0]!.text).toContain('update events e set article_count');
    expect(json(0)).toEqual([
      {
        id: 'news-kept',
        article_count: 4,
        source_count: 4,
        importance: 3,
        time_start: new Date(NOW - 150 * MIN).toISOString().replace('.000', ''),
        time_end: new Date(NOW - 10 * MIN).toISOString().replace('.000', ''),
        // Placed in a town already: it stays there.
        location_name: null,
        location_precision: null,
        location_confidence: null,
        country_code: null,
        lat: null,
        lon: null,
      },
    ]);
    expect(json(1)).toEqual([{ event_id: 'news-kept', article_id: 'art-wral.com-150' }]);
    expect(json(2)).toEqual([{ id: 'news-copy', into_id: 'news-kept' }]);
  });

  it('merges copies of one earthquake however worded, not another quake', async () => {
    const quake = (id: string, title: string, minutesAgo: number, articleIds: string[]) => ({
      ...storedCopy(id, articleIds, NOW - minutesAgo * MIN),
      title,
      time_end: new Date(NOW - minutesAgo * MIN),
      lat: 23.92,
      lon: -102.29,
      location_precision: 'country',
      country_code: 'MEX',
      location_name: 'Mexico',
    });
    const db = new FakeDb((text) =>
      isStoredNews(text)
        ? [
            quake('news-f96cba08b11575', 'Powerful Magnitude 6.8 Earthquake Rocks Mexico', 600, [
              'art-a.com-1',
              'art-b.com-2',
              'art-c.com-3',
            ]),
            quake('news-778e5cd5dd941a', '6.8-magnitude earthquake strikes southern Mexico', 345, [
              'art-d.com-4',
              'art-e.com-5',
            ]),
            quake('news-e04a4f00550d05', 'M4.0 earthquake strikes near Coacotla, Mexico', 300, [
              'art-f.com-6',
            ]),
          ]
        : [],
    );
    expect(await repoOn(db).repo.mergeStoredCopies()).toEqual({ stories: 1, merged: 1 });
    const [statements] = db.transactions;
    expect(JSON.parse(statements![2]!.params![0] as string)).toEqual([
      { id: 'news-778e5cd5dd941a', into_id: 'news-f96cba08b11575' },
    ]);
  });

  it('a quake kept on its country’s label point moves to the place its copies name', async () => {
    const quake = (
      id: string,
      title: string,
      articleIds: string[],
      where: Partial<ReturnType<typeof storedCopy>> & {
        location_name: string;
        location_confidence?: number;
      },
    ) => ({
      ...storedCopy(id, articleIds, NOW - 600 * MIN),
      title,
      location_confidence: 0.56,
      ...where,
    });
    const MEXICO = {
      lat: 23.92,
      lon: -102.29,
      location_precision: 'country',
      country_code: 'MEX',
      location_name: 'Mexico',
    };
    const db = new FakeDb((text) =>
      isStoredNews(text)
        ? [
            quake(
              'news-f96cba08b11575',
              'Powerful Magnitude 6.8 Earthquake Rocks Mexico',
              ['art-a.com-1', 'art-b.com-2', 'art-c.com-3'],
              MEXICO,
            ),
            quake(
              'news-db9b0ec7008da2',
              'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro',
              ['art-d.com-4'],
              {
                lat: 19.444,
                lon: -99.133,
                location_precision: 'city',
                country_code: 'MEX',
                location_name: 'Mexico City, Mexico',
                location_confidence: 0.75,
              },
            ),
            // Stored with Guatemala's code, before hintCountry.
            quake(
              'news-8be53134c7afa9',
              'Deep Magnitude 6.8 Earthquake Shakes Chiapas, Injuring Seven and Forcing More Than 1,000 Evacuations',
              ['art-e.com-5'],
              {
                lat: 16.5,
                lon: -91.75,
                location_precision: 'city',
                country_code: 'GTM',
                location_name: 'Chiapas, Mexico',
                location_confidence: 0.8,
              },
            ),
          ]
        : [],
    );
    expect(await repoOn(db).repo.mergeStoredCopies()).toEqual({ stories: 1, merged: 2 });
    const [statements] = db.transactions;
    expect(statements![0]!.text).toContain('location_name = coalesce(x.location_name');
    // Mexico City and Chiapas are named once each: the surer place, its confidence from one
    // article in five (0.8 × (0.6 + 0.4 / 5)).
    expect(JSON.parse(statements![0]!.params![0] as string)).toEqual([
      expect.objectContaining({
        id: 'news-f96cba08b11575',
        article_count: 5,
        location_name: 'Chiapas, Mexico',
        location_precision: 'city',
        location_confidence: 0.54,
        country_code: 'MEX',
        lat: 16.5,
        lon: -91.75,
      }),
    ]);
  });

  it('changes nothing when there are no copies', async () => {
    const db = new FakeDb((text) =>
      isStoredNews(text) ? [storedCopy('news-alone', ['art-kxan.com-10'], NOW - 10 * MIN)] : [],
    );
    expect(await repoOn(db).repo.mergeStoredCopies()).toEqual({ stories: 0, merged: 0 });
    expect(db.transactions).toHaveLength(0);
  });
});

describe('PostgreSQL repository: news stored by another instance (the Worker’s cron)', () => {
  it('search finds it: the stored live news is loaded, at most every few minutes', async () => {
    const [story] = await ingestWindow([copy('kxan.com', 10)]);
    const stored = eventToRow(story!.event, NOW);
    const db = new FakeDb((text) => (text.includes('events_in_window') ? [stored] : []));
    const { repo } = repoOn(db);
    const results = await repo.search('Congress', { limit: 10, nowMs: NOW, includeDemo: false });
    expect(results.map((r) => r.eventId)).toContain(stored.id);
    const loads = () => db.queries.filter((q) => q.text.includes('events_in_window')).length;
    expect(loads()).toBe(1);
    await repo.search('Congress', { limit: 10, nowMs: NOW + MIN, includeDemo: false });
    expect(loads()).toBe(1);
    await repo.search('Congress', { limit: 10, nowMs: NOW + 6 * MIN, includeDemo: false });
    expect(loads()).toBe(2);
  });

  it('search drops a copy the database has merged since it was loaded', async () => {
    const [story] = await ingestWindow([copy('kxan.com', 10)]);
    const kept = eventToRow(story!.event, NOW);
    const other = { ...kept, id: 'news-other-copy' };
    let merged = false;
    const db = new FakeDb((text) =>
      text.includes('events_in_window')
        ? [
            kept,
            merged ? { ...other, provenance: { ...other.provenance, mergedInto: kept.id } } : other,
          ]
        : [],
    );
    const { repo } = repoOn(db);
    const found = async (nowMs: number) =>
      (await repo.search('Congress', { limit: 10, nowMs, includeDemo: false })).map(
        (r) => r.eventId,
      );
    expect(await found(NOW)).toEqual(expect.arrayContaining([kept.id, other.id]));
    // The tidy-up (or another instance's run) merged it: the next load lets it go.
    merged = true;
    const later = await found(NOW + 6 * MIN);
    expect(later).toContain(kept.id);
    expect(later).not.toContain(other.id);
  });

  it('a server that stored the latest news itself does not load it back', async () => {
    let latest = new Date(NOW - MIN);
    const db = new FakeDb((text) => (text.includes('max(finished_at)') ? [{ at: latest }] : []));
    const { repo } = repoOn(db);
    await repo.recordIngestionRun({
      startedAt: new Date(NOW - 2 * MIN).toISOString(),
      finishedAt: latest.toISOString(),
      provider: 'gdelt+rss',
      queries: 1,
      fetched: 1,
      normalized: 1,
      deduplicated: 1,
      clusters: 1,
      located: 1,
      errors: [],
    });
    const loads = () => db.queries.filter((q) => q.text.includes('events_in_window')).length;
    await repo.search('Congress', { limit: 10, nowMs: NOW, includeDemo: false });
    expect(loads()).toBe(0);
    // Another instance stores newer news: loaded at the next check.
    latest = new Date(NOW + 2 * MIN);
    await repo.search('Congress', { limit: 10, nowMs: NOW + 6 * MIN, includeDemo: false });
    expect(loads()).toBe(1);
  });

  it('knows when news was last stored, from the ingestion log (checked once a minute)', async () => {
    const at = new Date(NOW - 5 * MIN);
    const db = new FakeDb((text) => (text.includes('ingestion_runs') ? [{ at }] : []));
    const { repo } = repoOn(db);
    expect(await repo.latestIngestionMs(NOW)).toBe(at.getTime());
    await repo.latestIngestionMs(NOW + 30_000);
    expect(db.queries.filter((q) => q.text.includes('ingestion_runs'))).toHaveLength(1);
  });
});
