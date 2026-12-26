import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import {
  CityLookupSchema,
  EventSummarySchema,
  MAX_EVENTS_PER_REQUEST,
  NEWS_BATCH_SIZE,
  SearchResultSchema,
  utcMs,
  type Article,
  type ClientAction,
  type EventSummary,
  type SearchResult,
} from '@worldlens/shared';
import { BATTLE_EVENTS, HISTORICAL_EVENTS } from '@worldlens/shared/data';
import { CityRouteQuery, createApp } from './app';
import { createDeps } from './deps';
import type { Env } from './env';
import {
  AiUnavailableError,
  type AiProvider,
  type AiTurnRequest,
  type AiTurnResponse,
} from './ai/provider';
import { FakePayPal } from './testing/fake-paypal';
import { copy, ingestWindow } from './testing/stories';
import { MemoryPaymentStore, type PaymentStore } from './payments/store';
import { redactSecrets } from './lib/redact';
import { classifyDatabaseUrl } from './data/sql';
import { describeDbError } from './data/postgres';
import { selectBorderSnapshot, HistoricalBordersProvider } from './providers/borders';
import { CityBoundaryProvider } from './providers/city-boundaries';
import { ProviderHealth } from './providers/health';
import { commonsFileFromUrl } from './providers/wikipedia';

const NOW = utcMs(2026, 10, 14, 11, 25, 42);
const offlineFetch = async () => new Response('offline', { status: 503 });

function setup(
  opts: {
    env?: Partial<Env>;
    ai?: AiProvider;
    paypal?: FakePayPal;
    paymentStore?: PaymentStore;
    fetchImpl?: typeof fetch;
  } = {},
) {
  const paypal = opts.paypal;
  const env: Env = {
    GDELT_ENABLED: 'false',
    ...(paypal
      ? {
          PAYPAL_CLIENT_ID: 'test-client-id',
          PAYPAL_CLIENT_SECRET: 'test-secret',
          PAYPAL_WEBHOOK_ID: 'WH-TEST',
        }
      : {}),
    ...opts.env,
  };
  let n = 0;
  const deps = createDeps(env, {
    now: () => NOW,
    fetchImpl: paypal ? paypal.fetch : (opts.fetchImpl ?? offlineFetch),
    ...(opts.ai ? { ai: opts.ai } : {}),
    ...(opts.paymentStore ? { paymentStore: opts.paymentStore } : {}),
    newId: () => `testid${String(++n).padStart(6, '0')}`,
  });
  const app = createApp(deps);
  const req = (path: string, init?: RequestInit) => app.request(path, init);
  const json = async <T = Record<string, unknown>>(path: string, init?: RequestInit) => {
    const r = await req(path, init);
    return { status: r.status, body: (await r.json()) as T, headers: r.headers };
  };
  const post = (path: string, body: unknown) =>
    json(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  return { app, deps, req, json, post };
}

const chat = (
  text: string,
  extra: Partial<{
    selectedEventId: string | null;
    mode: 'live' | 'historical';
    agent: boolean;
  }> = {},
) => ({
  messages: [{ role: 'user', content: text }],
  context: {
    mode: extra.mode ?? 'live',
    timeIso: '2026-10-14T11:25:42Z',
    resolution: 'day',
    selectedEventId: extra.selectedEventId ?? null,
    camera: { lat: 20, lon: 100, altitudeKm: 12000 },
    ...(extra.agent === undefined ? {} : { agent: extra.agent }),
  },
});

describe('health, config and security headers', () => {
  it('reports providers without leaking secrets', async () => {
    const { json } = setup({ paypal: new FakePayPal() });
    const { status, body, headers } = await json('/api/health');
    expect(status).toBe(200);
    expect(JSON.stringify(body)).not.toContain('test-secret');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-frame-options')).toBe('DENY');
    const cfg = await json<{ paypal: { clientId: string; environment: string } }>('/api/config');
    expect(cfg.body.paypal.clientId).toBe('test-client-id');
    expect(cfg.body.paypal.environment).toBe('sandbox');
  });
  it('only allows configured CORS origins', async () => {
    const { req } = setup();
    const ok = await req('/api/config', { headers: { Origin: 'http://localhost:5173' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const bad = await req('/api/config', { headers: { Origin: 'https://evil.example' } });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('events', () => {
  it('LIVE mode returns labelled demo events', async () => {
    const { json } = setup();
    const { body } = await json<{ events: Array<{ id: string; isDemo: boolean; title: string }> }>(
      '/api/events?mode=live',
    );
    expect(body.events.length).toBeGreaterThan(3);
    for (const e of body.events) if (e.isDemo) expect(e.title.startsWith('DEMO:')).toBe(true);
  });
  it('returns publisher spectra only for news with a political connection, including search and related news', async () => {
    const { json } = setup();
    const id = 'demo-news-taiwan-strait-drills';
    const { events } = (await json<{ events: EventSummary[] }>('/api/events?mode=live')).body;
    expect(
      events
        .filter((e) => e.politicalRelevance)
        .map((e) => e.id)
        .sort(),
    ).toEqual([id, 'demo-news-geneva-shipping-talks', 'demo-news-scs-shoal-standoff'].sort());
    for (const e of events) {
      const { publisherSpectrum: spectrum, politicalRelevance } = EventSummarySchema.parse(e);
      if (!politicalRelevance) {
        expect(spectrum).toBeUndefined();
        continue;
      }
      expect(spectrum).toBeDefined();
      expect(Object.values(spectrum!).reduce((a, b) => a + b, 0)).toBe(e.sourceCount);
    }
    const counts = events.find((e) => e.id === id)!.publisherSpectrum;
    const research = (
      await json<{ results: SearchResult[] }>('/api/search?q=Arctic')
    ).body.results.find((r) => r.type === 'NEWS');
    expect(research?.politicalRelevance).toBe(false);
    expect(research?.publisherSpectrum).toBeUndefined();
    const { results } = (await json<{ results: SearchResult[] }>('/api/search?q=Taiwan%20Strait'))
      .body;
    expect(SearchResultSchema.parse(results.find((s) => s.id === id))).toMatchObject({
      politicalRelevance: true,
      publisherSpectrum: counts,
    });
    const { related } = (
      await json<{ related: { event: EventSummary }[] }>(
        '/api/events/hist-first-taiwan-strait-crisis/context',
      )
    ).body;
    expect(related.find((r) => r.event.id === id)?.event.publisherSpectrum).toEqual(counts);
    expect(related.find((r) => r.event.kind === 'historical')?.event).not.toHaveProperty(
      'publisherSpectrum',
    );
  });
  it('pages a single publisher’s coverage beyond the event preview, even through a merged ID', async () => {
    const { json, deps } = setup();
    const [story] = await ingestWindow([copy('a.example', 10), copy('b.example', 12)]);
    const [other, selected] = story!.articles;
    const copies = (article: Article, n: number, start: number) =>
      Array.from({ length: n }, (_, i) => ({
        ...article,
        id: 'article-' + (i + start),
        publishedAt: new Date(NOW - (i + start) * 60_000).toISOString(),
      }));
    const later = copies(other!, 200, 0);
    const older = copies(selected!, 21, 200);
    await deps.repo.replaceLiveNews(
      [{ ...story!, articles: [...later, ...older.slice().reverse()] }],
      NOW,
    );
    // As when an older ID resolves through the database to the current event.
    deps.repo.getEvent = async () => story!.event;
    const path = '/api/events/news-merged/articles?sourceId=' + selected!.sourceId;
    const first = await json(path);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ articles: older.slice(0, 20), hasMore: true });
    expect((await json(path + '&offset=20')).body).toEqual({
      articles: older.slice(20),
      hasMore: false,
    });
    expect((await json(path + '&offset=21')).body).toEqual({ articles: [], hasMore: false });
  });
  it('validates publisher requests and rejects missing events', async () => {
    const { req } = setup();
    const path = '/api/events/demo-news-taiwan-strait-drills/articles';
    for (const query of [
      '',
      '?sourceId=bad%20id',
      '?sourceId=x&offset=-1',
      '?sourceId=x&offset=0.1',
      '?sourceId=x&offset=',
    ]) {
      expect((await req(path + query)).status).toBe(400);
    }
    expect((await req('/api/events/news-no-such-event/articles?sourceId=x')).status).toBe(404);
  });
  it('historical mode finds Waterloo on 18 June 1815 at day resolution', async () => {
    const { json } = setup();
    const { body } = await json<{ events: Array<{ id: string }>; finestPrecision: string }>(
      '/api/events?mode=historical&t=1815-06-18&res=day',
    );
    expect(body.events.map((e) => e.id)).toContain('hist-battle-of-waterloo');
    expect(body.finestPrecision).toBe('day');
  });
  it('lists on a day only what was happening on it', async () => {
    const { json } = setup();
    const ids = async (t: string, res: string) =>
      (
        await json<{ events: Array<{ id: string }> }>(
          `/api/events?mode=historical&t=${t}&res=${res}&limit=500`,
        )
      ).body.events.map((e) => e.id);
    const waterlooDay = await ids('1815-06-18', 'day');
    expect(waterlooDay).toEqual(
      expect.arrayContaining([
        'hist-battle-of-waterloo',
        'wd-Q920107', // Battle of Wavre, 18–19 June
        'wd-Q3485899', // Siege of Gaeta, 28 May – 8 August 1815
      ]),
    );
    // Over nine days before (the Final Act, 9 June), and sieges of January and of
    // 30 June – 12 August 1815 that Wikidata's year "1815" had put on every day of the year.
    expect(waterlooDay).not.toContain('hist-congress-of-vienna');
    expect(waterlooDay).not.toContain('wd-Q7510025'); // Siege of Fort St. Philip
    expect(waterlooDay).not.toContain('wd-Q15872978'); // Siege of Valenciennes
    expect(await ids('1815-06-09', 'day')).toContain('hist-congress-of-vienna');
    expect(await ids('1815-01-10', 'day')).toContain('wd-Q7510025');
    expect(await ids('1815-07-01', 'day')).toContain('wd-Q15872978');
    // A battle Wikidata dates only to a year is in that year, on none of its months or days.
    const yearOnly = BATTLE_EVENTS.find((e) => e.time.precision === 'year' && !e.time.end)!;
    const year = yearOnly.time.start;
    expect(await ids(year, 'year')).toContain(yearOnly.id);
    expect(await ids(`${year}-07`, 'month')).not.toContain(yearOnly.id);
    expect(await ids(`${year}-07-04`, 'day')).not.toContain(yearOnly.id);
  });
  it('lists the eruption of Tambora and the division of Korea on their days', async () => {
    const { json } = setup();
    const ids = async (t: string) =>
      (
        await json<{ events: Array<{ id: string }> }>(
          `/api/events?mode=historical&t=${t}&res=day&limit=500`,
        )
      ).body.events.map((e) => e.id);
    // Dated to the month, the great eruption (5–11 April 1815) and the division (10–17 August
    // 1945) were on none of their days.
    expect(await ids('1815-04-10')).toContain('hist-tambora-1815');
    expect(await ids('1815-04-20')).not.toContain('hist-tambora-1815');
    expect(await ids('1945-08-15')).toContain('hist-division-of-korea');
    expect(await ids('1945-08-20')).not.toContain('hist-division-of-korea');
  });
  it('lists on their days battles known to the day at one end only, or as a range of months', async () => {
    const { json } = setup();
    const events = async (t: string) =>
      (
        await json<{ events: Array<{ id: string; time: { label?: string } }> }>(
          `/api/events?mode=historical&t=${t}&res=day&limit=500`,
        )
      ).body.events;
    const ids = async (t: string) => (await events(t)).map((e) => e.id);
    // Battle of Rabaul: from 23 January 1942 to some day of February, so on 23 January – 1
    // February for certain; dated January – February, it was on no day. The label says what
    // is known.
    const rabaul = (await events('1942-01-23')).find((e) => e.id === 'wd-Q1572785');
    expect(rabaul?.time.label).toBe('23 Jan 1942 – Feb 1942');
    expect(await ids('1942-02-01')).toContain('wd-Q1572785');
    expect(await ids('1942-02-02')).not.toContain('wd-Q1572785');
    // Siege of Mostar: April 1992 as its point in time, 3 April 1992 – December 1993 as its
    // start and end. The month alone, kept when its row came first, was on no day.
    expect(await ids('1992-04-03')).toContain('wd-Q3724348');
    expect(await ids('1993-06-01')).toContain('wd-Q3724348');
    // Ice Cruise of the Baltic Fleet: March 1918 inside February – May 1918.
    expect(await ids('1918-04-01')).toContain('wd-Q673271');
  });
  it('marks the timeline where it lists a record (density)', async () => {
    const { json, req } = setup();
    const counts = async (res?: string) =>
      (
        await json<{ counts: number[] }>(
          `/api/events/density?from=1965-09-01&to=1966-01-01&bins=122${res ? `&res=${res}` : ''}`,
        )
      ).body.counts;
    const listed = async (t: string) =>
      (
        await json<{ events: Array<{ id: string }> }>(
          `/api/events?mode=historical&t=${t}&res=day&limit=500`,
        )
      ).body.events.some((e) => e.id === 'hist-indonesian-mass-killings-1965');
    // One bin a day. The mass killings of October 1965 – March 1966 (importance 4: weight 2)
    // are listed in October's month, but on days from 1 November only, where the day track
    // now marks them; it marked 1 October, which does not list them.
    const [days, months, unsaid] = [await counts('day'), await counts('month'), await counts()];
    const oct1 = 30;
    const nov1 = 61;
    expect(await listed('1965-10-01')).toBe(false);
    expect(await listed('1965-11-01')).toBe(true);
    expect(months[oct1]! - days[oct1]!).toBe(2);
    expect(days[nov1]! - months[nov1]!).toBe(2);
    // Without a resolution, each record counts at its start, as before.
    expect(unsaid).toEqual(months);
    expect((await req('/api/events/density?from=1965-09-01&to=1966-01-01&res=week')).status).toBe(
      400,
    );
  });
  it('includes Wikidata battles unless the battle layer is off', async () => {
    const { json } = setup();
    const url = '/api/events?mode=historical&t=1916-07-01&res=day';
    const on = await json<{ events: Array<{ id: string }> }>(url);
    expect(on.body.events.map((e) => e.id)).toContain('wd-Q132568'); // Battle of the Somme
    const off = await json<{ events: Array<{ id: string }> }>(`${url}&battles=0`);
    expect(off.body.events.some((e) => e.id.startsWith('wd-'))).toBe(false);
  });
  it('filters by local fighting before limiting, retaining the full campaign dates', async () => {
    const { json } = setup();
    const get = async (t: string, frontDay = 1) =>
      (
        await json<{ events: Array<{ id: string; time: { end?: string } }> }>(
          `/api/events?mode=historical&res=year&t=${t}&frontDay=${frontDay}&bbox=30,50,31,51&limit=1`,
        )
      ).body.events;
    const id = 'wd-Q700960';
    expect(await get('1943-11-02')).toEqual([]);
    expect(await get('1943-11-03')).toMatchObject([{ id, time: { end: '1943-12-22' } }]);
    expect(await get('1943-11-06T23:00:00Z')).toMatchObject([{ id }]);
    expect(await get('1943-11-07')).toEqual([]);
    expect(await get('1943-11-07', 0)).toMatchObject([{ id }]);
  });
  it('serves one marker per action and resolves old links to the same event', async () => {
    const { json } = setup();
    for (const [id, canonical, t] of [
      ['wd-Q4871838', 'wd-Q475544', '1800-05-05'],
      ['wd-Q2307727', 'wd-Q104726548', '1862-06-17'],
      ['wd-Q3636551', 'wd-Q188925', '1939-05-11'],
    ] as const) {
      const { body } = await json<{ events: { id: string }[] }>(
        '/api/events?mode=historical&res=day&frontDay=1&t=' + t,
      );
      const ids = body.events.map((e) => e.id);
      expect(ids).toContain(canonical);
      expect(ids).not.toContain(id);
      expect((await json<{ event: { id: string } }>('/api/events/' + id)).body.event.id).toBe(
        canonical,
      );
    }
  });
  it('returns the ceasefire lines valid on a date', async () => {
    const { json } = setup();
    const ids = async (t: string) =>
      (
        await json<{ frontlines: Array<{ id: string }> }>(`/api/geo/frontlines?t=${t}`)
      ).body.frontlines.map((f) => f.id);
    expect(await ids('1949-01-01')).toEqual(['line-korea-38th-parallel-1945']);
    expect(await ids('1950-06-24T23:00:00Z')).toEqual(['line-korea-38th-parallel-1945']);
    expect(await ids('1950-06-25')).toEqual([]);
    expect(await ids('1953-07-27')).toEqual(['line-korea-mdl-1953']);
    expect(await ids('1960-01-01')).toEqual(['line-korea-mdl-1953']);
    expect((await ids('2026-10-15')).sort()).toEqual([
      'line-cyprus-1974',
      'line-golan-1974',
      'line-kashmir-loc-1972',
      'line-korea-mdl-1953',
      'line-western-sahara-berm',
    ]);
  });
  it('rejects dates before 1800 (Coming Soon)', async () => {
    const { json } = setup();
    const { status, body } = await json<{ message: string }>(
      '/api/events?mode=historical&t=1750&res=year',
    );
    expect(status).toBe(400);
    expect(body.message).toBe('Before 1800 — Coming Soon');
  });
  it('filters by viewport bbox', async () => {
    const { json } = setup();
    const { body } = await json<{ events: Array<{ id: string }> }>(
      '/api/events?mode=historical&t=1945&res=year&bbox=5,45,20,56',
    );
    const ids = body.events.map((e) => e.id);
    expect(ids).toContain('hist-german-surrender-1945');
    expect(ids).not.toContain('hist-hiroshima-nagasaki');
  });
  it('serves as many events as the highest quality tier asks for, and no more', async () => {
    const { json } = setup();
    const url = '/api/events?mode=historical&t=1916&res=year&limit=';
    // HIGH asked for 800 while the API stopped at 500: every request failed on fast machines.
    const most = await json<{ events: unknown[] }>(`${url}${MAX_EVENTS_PER_REQUEST}`);
    expect(most.status).toBe(200);
    expect(most.body.events.length).toBeGreaterThan(0);
    expect((await json(`${url}${MAX_EVENTS_PER_REQUEST + 1}`)).status).toBe(400);
  });
  it('returns sources with perspectives; real ratings stay UNRATED', async () => {
    const { json } = setup();
    const { body } = await json<{
      sources: Array<{ rating: { value: string; illustrative: boolean } }>;
      perspectives: { byCountry: Record<string, number> };
    }>('/api/events/demo-news-taiwan-strait-drills/sources');
    expect(body.sources.length).toBeGreaterThanOrEqual(5);
    for (const s of body.sources)
      if (s.rating.value !== 'UNRATED') expect(s.rating.illustrative).toBe(true);
    expect(Object.keys(body.perspectives.byCountry).length).toBeGreaterThanOrEqual(4);
  });
  it('exposes Take Action only where it makes sense', async () => {
    const { json } = setup();
    const quake = await json<{ actions: unknown[] }>('/api/events/demo-news-sulawesi-quake-relief');
    expect(quake.body.actions.length).toBe(1);
    const drills = await json<{ actions: unknown[] }>('/api/events/demo-news-taiwan-strait-drills');
    expect(drills.body.actions.length).toBe(0);
    const hist = await json<{ actions: unknown[] }>('/api/events/hist-battle-of-waterloo');
    expect(hist.body.actions.length).toBe(0);
  });
  it('returns THEN ↔ NOW context, newest first', async () => {
    const { json } = setup();
    const { body } = await json<{ related: Array<{ event: { id: string } }> }>(
      '/api/events/demo-news-scs-shoal-standoff/context',
    );
    const ids = body.related.map((r) => r.event.id);
    expect(ids[0]).toBe('hist-south-china-sea-arbitration');
    expect(ids).toContain('hist-battle-of-paracel-islands');
  });
  it('falls back to heuristic framing when AI is unavailable and labels allegations', async () => {
    const { post } = setup();
    const { body } = await post('/api/events/demo-news-scs-shoal-standoff/framing', {});
    const framing = (
      body as {
        framing: { method: string; commonlyReported: Array<{ kind: string }>; caveats: string[] };
      }
    ).framing;
    expect(framing.method).toBe('heuristic');
    expect(framing.commonlyReported.some((c) => c.kind === 'allegation')).toBe(true);
    expect(framing.caveats.join(' ')).toContain('DEMO');
  });
  it('degrades gracefully when Wikipedia is unreachable', async () => {
    const { json } = setup();
    const { status, body } = await json<{ available: boolean }>(
      '/api/history/wikipedia?title=Battle_of_Waterloo',
    );
    expect(status).toBe(200);
    expect(body.available).toBe(false);
  });
});

describe('search', () => {
  const cases: Array<[string, string, string]> = [
    ['Berlin 1945', 'PLACE', 'Berlin'],
    ['Waterloo', 'HISTORY', 'Battle of Waterloo'],
    ['Nomonhan', 'HISTORY', 'Battles of Khalkhin Gol'],
    ['Möerskirch', 'HISTORY', 'Battle of Messkirch'],
    ['South China Sea', 'PLACE', 'South China Sea'],
    ['Napoleonic Wars', 'CONFLICT', 'Napoleonic Wars'],
    ['Ukraine', 'PLACE', 'Ukraine'],
  ];
  for (const [q, type, title] of cases) {
    it(`"${q}" → ${type} ${title}`, async () => {
      const { json } = setup();
      const { body } = await json<{ results: Array<{ type: string; title: string }> }>(
        `/api/search?q=${encodeURIComponent(q)}`,
      );
      expect(body.results.some((r) => r.type === type && r.title === title)).toBe(true);
    });
  }
  it('"Berlin 1945" also finds 1945 Berlin history; "Indonesia 1965" finds 1965 events', async () => {
    const { json } = setup();
    const berlin = await json<{ results: Array<{ eventId?: string }> }>(
      '/api/search?q=Berlin%201945',
    );
    expect(berlin.body.results.map((r) => r.eventId)).toContain('hist-battle-of-berlin');
    const indo = await json<{ results: Array<{ eventId?: string }> }>(
      '/api/search?q=Indonesia%201965',
    );
    expect(indo.body.results.map((r) => r.eventId)).toContain('hist-30-september-movement');
  });
});

describe('search bar: news since 2000', () => {
  const DAY = `'''Disasters and accidents'''
*[[Fukushima Daiichi nuclear disaster]]
**A hydrogen explosion damages a reactor building at the nuclear plant in [[Ōkuma, Fukushima|Ōkuma]], [[Japan]]. [https://www.bbc.co.uk/news/x (BBC)]`;
  /** Wikipedia: its search finds 14 March 2011; that day's page has the news. */
  const wikipedia = (content = DAY) => {
    const urls: string[] = [];
    const fetchImpl = (async (input: string | Request) => {
      const u = new URL(typeof input === 'string' ? input : input.url);
      urls.push(u.toString());
      if (u.hostname !== 'en.wikipedia.org') return new Response('offline', { status: 503 });
      if (u.searchParams.get('list') === 'search')
        return Response.json({
          query: { search: [{ title: 'Portal:Current events/2011 March 14' }] },
        });
      const pages = (u.searchParams.get('titles') ?? '')
        .split('|')
        .map((title) =>
          title === 'Portal:Current events/2011 March 14'
            ? { title, revisions: [{ slots: { main: { content } } }] }
            : { title, missing: true },
        );
      return Response.json({ query: { pages } });
    }) as typeof fetch;
    return { fetchImpl, urls };
  };

  it('lists past news on its own, best first, and says it is on', async () => {
    const w = wikipedia();
    const { json } = setup({ fetchImpl: w.fetchImpl });
    const r = await json<{ results: Array<{ type: string; id: string; title: string }> }>(
      '/api/search/past?q=Fukushima',
    );
    expect(r.status).toBe(200);
    expect(r.body.results).toHaveLength(1);
    expect(r.body.results[0]).toMatchObject({
      type: 'NEWS',
      id: expect.stringMatching(/^wnews-2011-03-14-/),
    });
    expect(r.headers.get('Cache-Control')).toBe('private, max-age=600');
    const config = await json<{ news: { past: boolean } }>('/api/config');
    expect(config.body.news.past).toBe(true);
  });

  it('ignores a plain archived disaster even if the spectrum endpoint is called directly', async () => {
    const ai = new ScriptedAi([]);
    const { json, post } = setup({ ai, fetchImpl: wikipedia().fetchImpl });
    const { results } = (await json<{ results: SearchResult[] }>('/api/search/past?q=Fukushima'))
      .body;
    expect(results[0]?.politicalRelevance).toBe(false);
    expect(results[0]?.publisherSpectrum).toBeUndefined();
    const response = await post('/api/news/spectrum', { ids: [results[0]!.id] });
    expect(response.body).toEqual({ readings: {} });
    expect(ai.requests).toHaveLength(0);
  });

  it.each(['archive', 'citation'])('grounds past news spectrum in the %s text', async (basis) => {
    const policy = DAY.replace(
      'A hydrogen explosion damages a reactor building',
      'Parliament debates new safety legislation',
    );
    const cited = 'Parliament discusses nuclear safety law in Japan';
    const quote = basis === 'archive' ? 'new safety legislation' : cited;
    const w = wikipedia(
      basis === 'archive'
        ? policy
        : policy.replace(
            '[https://www.bbc.co.uk/news/x (BBC)]',
            `<ref>{{Cite news |url=https://www.bbc.co.uk/news/x |title=${cited} |work=BBC}}</ref>`,
          ),
    );
    const ai = new ScriptedAi([spectrumReply({ ...reading(quote), position: 'CENTER' })]);
    const { json, post } = setup({ ai, fetchImpl: w.fetchImpl });
    const { results } = (await json<{ results: SearchResult[] }>('/api/search/past?q=Fukushima'))
      .body;
    const id = results[0]!.id;
    expect(results[0]?.politicalRelevance).toBe(true);
    expect(results[0]?.publisherSpectrum).toBeDefined();
    const response = await post('/api/news/spectrum', { ids: [id] });
    expect(response.body).toMatchObject({
      readings: {
        [id]: { method: 'ai', position: 'CENTER', confidence: 'low', quote, basis, textCount: 1 },
      },
    });
    const prompt = ai.requests[0]?.messages[0]?.content;
    expect(prompt).toContain(quote);
    expect(prompt).not.toContain('Source cited by Wikipedia');
    expect(prompt).not.toContain('bbc.co.uk');
  });

  it('the instant search never asks Wikipedia; too short a query is refused', async () => {
    const w = wikipedia();
    const { json } = setup({ fetchImpl: w.fetchImpl });
    await json('/api/search?q=Fukushima');
    expect(w.urls.filter((u) => u.includes('wikipedia.org/w/api.php'))).toEqual([]);
    expect((await json('/api/search/past?q=ab')).status).toBe(400);
  });

  it('Wikipedia down: a clear 502; turned off: nothing, and the bar is told', async () => {
    const down = setup();
    const r = await down.json<{ error: string }>('/api/search/past?q=Fukushima');
    expect(r.status).toBe(502);
    expect(r.body.error).toBe('PAST_NEWS_UNAVAILABLE');
    const off = setup({ env: { PAST_NEWS_ENABLED: 'false' } });
    expect((await off.json('/api/search/past?q=Fukushima')).body).toEqual({
      results: [],
      available: false,
    });
    expect((await off.json<{ news: { past: boolean } }>('/api/config')).body.news.past).toBe(false);
  });
});

describe('offline assistant (no AI key)', () => {
  const tools = (actions: ClientAction[]) => actions.map((a) => a.tool);

  it('a city asked for is marked (its boundary, or a pin) — the mark flies there itself', async () => {
    // The globe's own place names, as the web app serves them.
    const names = { v: 1, places: [['c5cv', 'Lyon', 45.77, 4.83, 3, 'c']] };
    const fetchImpl = (async (input: string | Request) =>
      String(typeof input === 'string' ? input : input.url).endsWith('/data/places/names.json')
        ? Response.json(names)
        : new Response('offline', { status: 503 })) as typeof fetch;
    const { post } = setup({ fetchImpl });
    const r = (await post('/api/ai/chat', chat('Lyon'))).body as { actions: ClientAction[] };
    expect(r.actions).toEqual([
      { tool: 'highlight_place', args: { name: 'Lyon', kind: 'city', id: 'c5cv' } },
    ]);
    // The names cannot be read: it flies there, as it always did.
    const plain = (await setup().post('/api/ai/chat', chat('Lyon'))).body as {
      actions: ClientAction[];
    };
    expect(tools(plain.actions)).toEqual(['fly_to']);
  });

  it('a city its search found is marked only if the globe’s own city of that name is that one', async () => {
    // The globe's only Douglas is in Arizona; the search finds Douglas on the Isle of Man.
    const names = { v: 1, places: [['c45d', 'Douglas', 31.359, -109.548, 6, 'c']] };
    const fetchImpl = (async (input: string | Request) =>
      String(typeof input === 'string' ? input : input.url).endsWith('/data/places/names.json')
        ? Response.json(names)
        : new Response('offline', { status: 503 })) as typeof fetch;
    const { post } = setup({ fetchImpl });
    const r = (await post('/api/ai/chat', chat('Douglas'))).body as { actions: ClientAction[] };
    // Nothing is marked in Arizona: the globe flies to the one the search found.
    expect(tools(r.actions)).not.toContain('highlight_place');
    const fly = r.actions.find((x) => x.tool === 'fly_to')!;
    expect((fly.args as { lat: number }).lat).toBeCloseTo(54.15, 1);
  });

  it('"What is happening near Taiwan?" returns to live, flies there and opens a nearby event', async () => {
    const { post } = setup();
    const { body } = await post('/api/ai/chat', chat('What is happening near Taiwan?'));
    const r = body as { mode: string; actions: ClientAction[]; reply: string; notice: string };
    expect(r.mode).toBe('offline');
    expect(tools(r.actions)).toEqual(
      expect.arrayContaining(['return_to_live', 'fly_to', 'open_event']),
    );
    expect(r.reply).toContain('DEMO');
    expect(r.notice).toContain('AI is not configured');
  });
  it("walks Germany's territorial changes 1933–1945 with honest border notes", async () => {
    const { post } = setup();
    const { body } = await post(
      '/api/ai/chat',
      chat("Show me Germany's territorial changes between 1933 and 1945"),
    );
    const r = body as { actions: ClientAction[]; reply: string };
    expect(r.actions[0]).toEqual({ tool: 'set_time', args: { date: '1933', resolution: 'year' } });
    expect(r.actions).toContainEqual({ tool: 'highlight_region', args: { country: 'DEU' } });
    const opened = r.actions
      .filter((a) => a.tool === 'open_event')
      .map((a) => (a.args as { event_id: string }).event_id);
    expect(opened).toEqual(
      expect.arrayContaining([
        'hist-saar-referendum-1935',
        'hist-anschluss',
        'hist-munich-agreement',
      ]),
    );
    expect(r.reply).toMatch(/1930|snapshot|approximate/i);
  });
  it('steps through territorial changes at times that list them, however they are dated', async () => {
    const opened = async () => {
      const { post, json } = setup();
      const { body } = await post(
        '/api/ai/chat',
        chat('How did the territory of South Korea change between 1945 and 1953?'),
      );
      const steps: Array<{ id: string; listed: boolean }> = [];
      let at: { date: string; resolution: string } | null = null;
      for (const a of (body as { actions: ClientAction[] }).actions) {
        if (a.tool === 'set_time') at = a.args as { date: string; resolution: string };
        if (a.tool !== 'open_event' || !at) continue;
        const id = (a.args as { event_id: string }).event_id;
        const list = await json<{ events: Array<{ id: string }> }>(
          `/api/events?mode=historical&t=${at.date}&res=${at.resolution}&limit=500`,
        );
        steps.push({ id, listed: list.body.events.some((e) => e.id === id) });
      }
      return steps;
    };
    expect(await opened()).toContainEqual({ id: 'hist-division-of-korea', listed: true });
    // Dated only to the month, as the division of Korea was: opened on 1 August 1945, a day
    // that does not list it. It opens in its month.
    const korea = HISTORICAL_EVENTS.find((e) => e.id === 'hist-division-of-korea')!;
    const dated = korea.time;
    korea.time = { start: '1945-08', precision: 'month', approximate: false };
    try {
      const steps = await opened();
      expect(steps.map((s) => s.id)).toContain('hist-division-of-korea');
      expect(steps.filter((s) => !s.listed)).toEqual([]);
    } finally {
      korea.time = dated;
    }
  });
  it('"I have $20. How can I help?" opens a review screen only — never pays', async () => {
    const { post } = setup();
    const { body } = await post('/api/ai/chat', chat('I have $20. How can I help?'));
    const r = body as { actions: ClientAction[]; reply: string };
    const take = r.actions.find((a) => a.tool === 'open_take_action');
    expect(take).toBeDefined();
    expect((take!.args as { amount_usd: number }).amount_usd).toBe(20);
    expect(r.reply).toMatch(/SANDBOX/);
    expect(r.reply).toMatch(/no real money/i);
  });
  it('"Why does this matter historically?" tours linked history', async () => {
    const { post } = setup();
    const { body } = await post(
      '/api/ai/chat',
      chat('Why does this matter historically?', {
        selectedEventId: 'demo-news-taiwan-strait-drills',
      }),
    );
    const r = body as { actions: ClientAction[]; reply: string };
    expect(r.actions.filter((a) => a.tool === 'set_time').length).toBeGreaterThanOrEqual(3);
    expect(r.reply).toContain('Third Taiwan Strait Crisis');
  });
  it('linked history is named from the selected event’s side, later events as later', async () => {
    const { post } = setup();
    const { body } = await post(
      '/api/ai/chat',
      chat('Why does this matter historically?', { selectedEventId: 'hist-fall-of-berlin-wall' }),
    );
    const { reply } = body as { reply: string };
    expect(reply).toContain('Later development: German reunification');
    expect(reply).toContain('Earlier context: Construction of the Berlin Wall begins');
  });
  it('validates chat requests', async () => {
    const { post } = setup();
    const { status } = await post('/api/ai/chat', { messages: [], context: {} });
    expect(status).toBe(400);
  });
});

/** A scripted model: returns queued responses in order. */
class ScriptedAi implements AiProvider {
  readonly name = 'scripted';
  readonly available = true;
  requests: AiTurnRequest[] = [];
  constructor(private script: Array<Anthropic.Beta.BetaContentBlock[] | Error | 'refusal'>) {}
  modelFor(): string {
    return 'claude-opus-5-5';
  }
  async turn(req: AiTurnRequest): Promise<AiTurnResponse> {
    this.requests.push(structuredClone(req));
    const next = this.script.shift();
    if (!next) throw new Error('script exhausted');
    if (next instanceof Error) throw next;
    const content = next === 'refusal' ? [] : next;
    const toolUse = content.some((b) => b.type === 'tool_use');
    return {
      model: 'claude-opus-5-5',
      content,
      stopReason: next === 'refusal' ? 'refusal' : toolUse ? 'tool_use' : 'end_turn',
      usage: { input_tokens: 1000, output_tokens: 200 },
    };
  }
}
const toolUse = (id: string, name: string, input: unknown) =>
  ({
    type: 'tool_use',
    id,
    name,
    input,
    caller: { type: 'direct' },
  }) as unknown as Anthropic.Beta.BetaContentBlock;
const textBlock = (text: string) =>
  ({ type: 'text', text, citations: null }) as unknown as Anthropic.Beta.BetaContentBlock;

const reading = (quote: string, story = 0, passage = 0) => ({
  story,
  passage,
  quote,
  position: 'CENTER-LEFT',
  confidence: 'medium',
  reason: 'The text emphasizes the policy as a benefit.',
});
const spectrumReply = (...readings: ReturnType<typeof reading>[]) => [
  textBlock(JSON.stringify({ readings })),
];

describe('POST /api/news/spectrum', () => {
  const url = '/api/news/spectrum';
  const first = 'Opinion: We should strengthen unions';
  const second = 'Opinion: We must cut taxes';
  async function stories() {
    const [a] = await ingestWindow([copy('a.example', 5, first)]);
    const [b] = await ingestWindow([copy('b.example', 4, second)]);
    return [a!, b!].sort((a, b) => a.event.id.localeCompare(b.event.id));
  }

  it('checks exact passages and refreshes the cache when the same article changes', async () => {
    const before = 'The proposal would strengthen worker protections.';
    const after = 'The proposal now excludes temporary contracts.';
    const ai = new ScriptedAi([
      spectrumReply(reading(before, 0, 1)),
      spectrumReply(reading(after, 0, 1)),
    ]);
    const { post, deps } = setup({ ai });
    const [story] = await ingestWindow([copy('a.example', 4), copy('b.example', 5)]);
    const { event, articles } = story!;
    articles[1]!.headline = 'Second newspaper reports on the proposed protections';
    const article = articles[0]!;
    const update = (snippet: string) =>
      deps.repo.replaceLiveNews(
        [
          {
            ...story!,
            articles: [{ ...article, snippet }, articles[1]!],
          },
        ],
        NOW,
      );
    await update(before);
    const request = () => post(url, { ids: [event.id, event.id] });
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      readings: {
        [event.id]: {
          method: 'ai',
          model: ai.modelFor(),
          position: 'CENTER-LEFT',
          confidence: 'medium',
          basis: 'snippet',
          articleId: article.id,
          quote: before,
          sourceCount: 2,
          textCount: 3,
        },
      },
    });
    expect((await request()).body).toEqual(response.body);
    const current = await deps.repo.getArticles(event.id, NOW);
    expect(deps.newsSpectrum.lookup(event, current, ai)?.quote).toBe(before);
    expect(ai.requests).toHaveLength(1);
    expect(ai.requests[0]).toMatchObject({ tier: 'fast', purpose: 'news-spectrum' });
    expect(JSON.stringify(ai.requests[0]!.messages)).not.toContain('.example');
    await update(after);
    expect(
      deps.newsSpectrum.lookup(event, await deps.repo.getArticles(event.id, NOW), ai),
    ).toBeUndefined();
    expect((await request()).body).toMatchObject({
      readings: { [event.id]: { method: 'ai', quote: after, articleId: article.id } },
    });
    expect(ai.requests).toHaveLength(2);
    expect(deps.budget.recent.map((r) => r.purpose)).toEqual(['news-spectrum', 'news-spectrum']);
  });

  it('rejects a quote from a different story without discarding or repeating the valid result', async () => {
    const group = await stories();
    const valid = group[0]!,
      other = group[1]!;
    const quote = valid.articles[0]!.headline;
    const otherQuote = other.articles[0]!.headline;
    const ai = new ScriptedAi([
      spectrumReply(reading(quote, 1), reading(quote)),
      spectrumReply(reading(otherQuote)),
    ]);
    const { post, deps } = setup({ ai });
    await deps.repo.replaceLiveNews(group, NOW);
    const request = () => post(url, { ids: [other.event.id, valid.event.id] });
    expect((await request()).body).toMatchObject({
      readings: {
        [valid.event.id]: { method: 'ai', quote, confidence: 'low', basis: 'headline' },
        [other.event.id]: { method: 'local', fallback: 'unverified', confidence: 'low' },
      },
    });
    expect((await request()).body).toMatchObject({
      readings: { [other.event.id]: { method: 'ai', quote: otherQuote } },
    });
    expect(ai.requests).toHaveLength(2);
    expect(ai.requests[1]?.messages[0]?.content).not.toContain(quote);
  });

  it('uses a single reading for the old and new IDs of a merged story', async () => {
    const [story] = await stories();
    const ai = new ScriptedAi([spectrumReply(reading(story!.articles[0]!.headline))]);
    const { post, deps } = setup({ ai });
    const id = story!.event.id;
    deps.repo.getNewsSamples = async (ids) => new Map(ids.map((key) => [key, story!]));
    const { body } = await post(url, { ids: [id, 'news-old'] });
    const readings = (body as { readings: Record<string, unknown> }).readings;
    expect(readings[id]).toMatchObject({ method: 'ai' });
    expect(readings['news-old']).toEqual(readings[id]);
    expect(ai.requests).toHaveLength(1);
    expect(JSON.parse(String(ai.requests[0]!.messages[0]!.content))).toHaveLength(1);
  });

  it('does not accept quoted speech alone as evidence of a writer’s framing', async () => {
    const words = 'we must cut taxes';
    const [story] = await ingestWindow([
      copy('a.example', 4, 'Lawmakers say “we must cut taxes” during a hearing'),
    ]);
    const ai = new ScriptedAi([spectrumReply({ ...reading(words), position: 'CENTER-RIGHT' })]);
    const { post, deps } = setup({ ai });
    await deps.repo.replaceLiveNews([story!], NOW);
    const id = story!.event.id;
    const response = await post(url, { ids: [id] });
    expect(response.body).toMatchObject({
      readings: {
        [id]: {
          method: 'local',
          position: 'CENTER',
          confidence: 'low',
          fallback: 'unverified',
        },
      },
    });
  });

  it('accepts only bounded ID batches and skips demo, history and absent events', async () => {
    const ai = new ScriptedAi([]);
    const { post, deps } = setup({ ai });
    const group = await stories();
    await deps.repo.replaceLiveNews(group, NOW);
    const ids = [group[0]!.event.id];
    for (const invalid of [
      { ids, text: 'Please analyze this instead' },
      { ids: ['an arbitrary headline'] },
      { ids: [] },
      { ids: Array(NEWS_BATCH_SIZE + 1).fill(ids[0]) },
    ])
      expect((await post(url, invalid)).status).toBe(400);
    const response = await post(url, {
      ids: ['demo-news-taiwan-strait-drills', 'hist-battle-of-waterloo', 'news-absent'],
    });
    expect(response.body).toEqual({ readings: {} });
    expect(ai.requests).toHaveLength(0);
  });

  it('keeps unrelated stories out of model inputs, response, cache and budget', async () => {
    const sport = 'Premier League fans vote for goal of the season';
    const [match] = await ingestWindow([copy('sport.example', 5, sport)]);
    const [policy] = await stories();
    const ai = new ScriptedAi([spectrumReply(reading(policy!.articles[0]!.headline))]);
    const { post, deps } = setup({ ai });
    await deps.repo.replaceLiveNews([match!, policy!], NOW);
    const ids = [match!.event.id];
    expect((await post(url, { ids })).body).toEqual({ readings: {} });
    expect(deps.budget.recent).toHaveLength(0);
    expect(ai.requests).toHaveLength(0);
    const result = await post(url, { ids: [...ids, policy!.event.id] });
    expect(Object.keys((result.body as { readings: object }).readings)).toEqual([policy!.event.id]);
    expect(ai.requests).toHaveLength(1);
    expect(ai.requests[0]!.messages[0]!.content).not.toContain(sport);
    expect(deps.newsSpectrum.lookup(match!.event, match!.articles, ai)).toBeUndefined();
  });

  it('retains a clear policy connection when only the feed excerpt describes it', async () => {
    const { deps, json } = setup();
    const [news] = await ingestWindow([
      {
        ...copy('local.example', 5, 'Rebuilding continues after floods in Washington'),
        snippet: 'The governor vetoed the proposed relief package.',
      },
    ]);
    await deps.repo.replaceLiveNews([news!], NOW);
    const { results } = (await json<{ results: SearchResult[] }>('/api/search?q=Rebuilding')).body;
    expect(results.find((r) => r.id === news!.event.id)).toMatchObject({
      politicalRelevance: true,
      publisherSpectrum: { UNRATED: 1 },
    });
  });

  it('uses a low-confidence local reading when AI is disabled or the budget is exhausted', async () => {
    const ai = new ScriptedAi([]);
    const group = await stories();
    for (const [fallback, client] of [
      ['disabled', setup()],
      ['budget', setup({ ai, env: { AI_DAILY_BUDGET_USD: '0' } })],
    ] as const) {
      await client.deps.repo.replaceLiveNews(group, NOW);
      const { body } = await client.post(url, { ids: group.map((s) => s.event.id) });
      for (const { event, articles } of group) {
        expect(body).toMatchObject({
          readings: {
            [event.id]: {
              method: 'local',
              fallback,
              confidence: 'low',
              basis: 'headline',
              position: articles[0]!.headline === first ? 'CENTER-LEFT' : 'CENTER-RIGHT',
            },
          },
        });
      }
    }
    expect(ai.requests).toHaveLength(0);
  });

  it('keeps the local fallback available for provider errors and rate limits', async () => {
    const ai = new ScriptedAi([
      [textBlock('invalid JSON')],
      'refusal',
      new AiUnavailableError('AI provider unreachable'),
    ]);
    const { deps, post } = setup({ ai, env: { AI_REQUESTS_PER_MINUTE: '3' } });
    const [story] = await ingestWindow([copy('a.example', 5)]);
    await deps.repo.replaceLiveNews([story!], NOW);
    const id = story!.event.id;
    for (const fallback of ['unverified', 'unavailable', 'unavailable', 'busy']) {
      const response = await post(url, { ids: [id] });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        readings: { [id]: { method: 'local', position: 'CENTER', confidence: 'low', fallback } },
      });
    }
    expect(ai.requests).toHaveLength(3);
  });
});

describe('AI agent tool layer', () => {
  it.each([true, false])(
    'returns a grounded document as the final answer (agent=%s)',
    async (agent) => {
      const report = {
        title: 'Waterloo in 1815',
        format: 'pdf',
        body: 'Outcome:\n- The coalition defeated Napoleon near Waterloo.',
      };
      const ai = new ScriptedAi([
        [toolUse('lookup', 'get_event', { event_id: 'hist-battle-of-waterloo' })],
        [toolUse('report', 'create_document', report)],
      ]);
      const { post } = setup({ ai });
      const { body } = await post('/api/ai/chat', chat('Write a DOCX about Waterloo', { agent }));
      expect(body).toMatchObject({
        mode: 'ai',
        document: { format: 'docx', title: report.title },
        actions: [],
        reply: report.body,
        citations: expect.arrayContaining([
          expect.objectContaining({ url: expect.stringContaining('Battle_of_Waterloo') }),
        ]),
      });
      expect(ai.requests).toHaveLength(2);
      expect(ai.requests[0]?.tools?.some((t) => t.name === 'create_document')).toBe(true);
    },
  );

  it('rejects unsupported document formats and file requests without WorldLens data', async () => {
    const document = {
      title: 'No evidence',
      body: 'No WorldLens data was found for this request.',
    };
    const ai = new ScriptedAi([
      [toolUse('missing', 'get_event', { event_id: 'unrelated' })],
      [toolUse('empty', 'create_document', { ...document, format: 'pdf' })],
      [toolUse('invalid', 'create_document', { ...document, format: 'exe' })],
      [textBlock('Please select a news story or historical event.')],
    ]);
    const { post } = setup({ ai });
    const { body } = await post('/api/ai/chat', chat('Make a PDF'));
    expect(body).not.toHaveProperty('document');
    expect(body).not.toHaveProperty('subject');
    expect(body).toMatchObject({ toolTrace: [{ ok: false }, { ok: false }, { ok: false }] });
  });

  it('validates tool calls, resolves places, rejects unsafe or invalid calls', async () => {
    const ai = new ScriptedAi([
      [
        toolUse('t1', 'fly_to', { place: 'Taiwan' }),
        toolUse('t2', 'set_time', { date: '1750' }),
        toolUse('t3', 'capture_payment', { order: 'X' }),
        toolUse('t4', 'open_event', { event_id: 'does-not-exist' }),
        toolUse('t5', 'search_events', { query: 'Taiwan Strait' }),
      ],
      [textBlock('Here is the Taiwan Strait. [DEMO] scenario shown.')],
    ]);
    const { post } = setup({ ai });
    const { body } = await post('/api/ai/chat', chat('Take me to Taiwan'));
    const r = body as {
      mode: string;
      actions: ClientAction[];
      toolTrace: Array<{ tool: string; ok: boolean }>;
      usage: { costUsd: number };
    };
    expect(r.mode).toBe('ai');
    expect(r.actions).toHaveLength(1);
    expect(r.actions[0]!.tool).toBe('fly_to');
    expect((r.actions[0]!.args as { lat: number }).lat).toBeCloseTo(23.65, 1);
    const ok = Object.fromEntries(r.toolTrace.map((t) => [t.tool, t.ok]));
    expect(ok).toEqual({
      fly_to: true,
      set_time: false,
      capture_payment: false,
      open_event: false,
      search_events: true,
    });
    expect(r.usage.costUsd).toBeGreaterThan(0);
    // Tool results were sent back as one user message with is_error for failures.
    const second = ai.requests[1]!;
    const results = second.messages[second.messages.length - 1]!.content as Array<{
      type: string;
      is_error?: boolean;
    }>;
    expect(results.filter((b) => b.type === 'tool_result')).toHaveLength(5);
    expect(results.filter((b) => b.is_error)).toHaveLength(3);
  });

  it('a question asked from an event names that event to the model and selects it', async () => {
    const ai = new ScriptedAi([[textBlock('It ended the war in Europe.')]]);
    const { post } = setup({ ai });
    const body = chat('What did this change?');
    const about = {
      eventId: 'hist-berlin-1945-surrender',
      title: 'German Instrument of Surrender',
    };
    (body.messages[0] as Record<string, unknown>).about = about;
    await post('/api/ai/chat', body);
    const sent = ai.requests[0]!.messages[0]!.content as Array<{ type: string; text: string }>;
    expect(sent[0]!.text).toContain('German Instrument of Surrender');
    expect(sent[0]!.text).toContain('event_id hist-berlin-1945-surrender');
    expect(sent[1]!.text).toContain('selected_event=hist-berlin-1945-surrender');
  });

  it('chat mode offers only data tools and never returns globe actions', async () => {
    const ai = new ScriptedAi([
      [
        toolUse('t1', 'fly_to', { place: 'Taiwan' }),
        toolUse('t2', 'search_events', { query: 'Taiwan Strait' }),
      ],
      [textBlock('The Taiwan Strait is between Taiwan and mainland China.')],
    ]);
    const { post } = setup({ ai });
    const { body } = await post('/api/ai/chat', chat('Take me to Taiwan', { agent: false }));
    const r = body as { actions: ClientAction[]; toolTrace: Array<{ tool: string; ok: boolean }> };
    expect(r.actions).toEqual([]);
    expect(Object.fromEntries(r.toolTrace.map((t) => [t.tool, t.ok]))).toEqual({
      fly_to: false,
      search_events: true,
    });
    const offered = (ai.requests[0]!.tools ?? []).map((t) => t.name);
    expect(offered).toContain('search_events');
    expect(offered).not.toContain('fly_to');
    expect(offered).not.toContain('zoom');
    expect(ai.requests[0]!.system).toContain('Chat (not Agent)');
  });

  it('chat mode keeps the offline assistant from moving the globe too', async () => {
    const ai = new ScriptedAi([new AiUnavailableError('AI provider unreachable')]);
    const { post } = setup({ ai });
    const { body } = await post('/api/ai/chat', chat('Return to live', { agent: false }));
    expect((body as { actions: ClientAction[] }).actions).toEqual([]);
  });

  it('agent mode offers zoom and pan, relative to the current view', async () => {
    const ai = new ScriptedAi([
      [toolUse('t1', 'zoom', { direction: 'in' }), toolUse('t2', 'pan', { direction: 'east' })],
      [textBlock('Zoomed in and moved east.')],
    ]);
    const { post } = setup({ ai });
    const { body } = await post('/api/ai/chat', chat('Closer, and a bit east'));
    expect((body as { actions: ClientAction[] }).actions).toEqual([
      { tool: 'zoom', args: { direction: 'in' } },
      { tool: 'pan', args: { direction: 'east' } },
    ]);
    expect((ai.requests[0]!.tools ?? []).map((t) => t.name)).toEqual(
      expect.arrayContaining(['zoom', 'pan', 'fly_to', 'highlight_region']),
    );
  });

  it('falls back to the offline assistant when the AI provider fails', async () => {
    const ai = new ScriptedAi([new AiUnavailableError('AI provider unreachable')]);
    const { post } = setup({ ai });
    const { body } = await post('/api/ai/chat', chat('Return to live'));
    const r = body as { mode: string; actions: ClientAction[]; notice: string };
    expect(r.mode).toBe('offline');
    expect(r.actions[0]?.tool).toBe('return_to_live');
    expect(r.notice).toContain('unreachable');
  });
});

describe('PayPal sandbox payments', () => {
  const terms = {
    beneficiary: 'WorldLens Sandbox Relief Fund',
    purpose: 'Emergency relief — demo scenario',
    sandboxAcknowledged: true,
  };
  const order = (amount = '20.00', extra: Record<string, unknown> = {}) => ({
    actionOptionId: 'act-quake-relief-sandbox',
    eventId: 'demo-news-sulawesi-quake-relief',
    amount,
    currency: 'USD',
    reviewedTerms: terms,
    ...extra,
  });

  it('reports not-configured without pretending success', async () => {
    const { post } = setup();
    const { status, body } = await post('/api/payments/orders', order());
    expect(status).toBe(503);
    expect((body as { error: string }).error).toBe('PAYPAL_NOT_CONFIGURED');
  });

  it('creates an order, captures after approval, and is idempotent', async () => {
    const pp = new FakePayPal();
    const { post, json } = setup({ paypal: pp });
    const created = await post('/api/payments/orders', order());
    expect(created.status).toBe(200);
    const { orderId, paymentId } = created.body as { orderId: string; paymentId: string };
    expect(pp.orders.get(orderId)!.amount).toEqual({ currency_code: 'USD', value: '20.00' });
    expect(pp.orders.get(orderId)!.description).toContain('SANDBOX DEMO');

    // Capturing before buyer approval must not succeed.
    const early = await post(`/api/payments/orders/${orderId}/capture`, {});
    expect(early.status).toBe(502);

    pp.approve(orderId);
    const cap = await post(`/api/payments/orders/${orderId}/capture`, {});
    expect(cap.status).toBe(200);
    const payment = (cap.body as { payment: { state: string; captureId: string; amount: string } })
      .payment;
    expect(payment.state).toBe('CAPTURED');
    expect(payment.captureId).toBe(`CAP${orderId}`);

    const again = await post(`/api/payments/orders/${orderId}/capture`, {});
    expect((again.body as { payment: { state: string } }).payment.state).toBe('CAPTURED');
    const refreshed = await json<{ payment: { state: string } }>(`/api/payments/${paymentId}`);
    expect(refreshed.body.payment.state).toBe('CAPTURED');
  });

  it('records cancellation and never reports success for a cancelled order', async () => {
    const pp = new FakePayPal();
    const { post } = setup({ paypal: pp });
    const { orderId } = (await post('/api/payments/orders', order('5'))).body as {
      orderId: string;
    };
    const cancelled = await post(`/api/payments/orders/${orderId}/cancel`, {});
    expect((cancelled.body as { payment: { state: string } }).payment.state).toBe('CANCELLED');
  });

  it('rejects mismatched terms, out-of-range amounts and options not offered for the event', async () => {
    const { post } = setup({ paypal: new FakePayPal() });
    expect(
      (
        await post(
          '/api/payments/orders',
          order('20', { reviewedTerms: { ...terms, purpose: 'Something else' } }),
        )
      ).status,
    ).toBe(409);
    expect((await post('/api/payments/orders', order('9999'))).status).toBe(400);
    expect(
      (
        await post(
          '/api/payments/orders',
          order('20', { eventId: 'demo-news-taiwan-strait-drills' }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await post(
          '/api/payments/orders',
          order('20', { reviewedTerms: { ...terms, sandboxAcknowledged: false } }),
        )
      ).status,
    ).toBe(400);
    expect((await post('/api/payments/orders', order('20', { currency: 'EUR' }))).status).toBe(400);
    expect((await post('/api/payments/orders', order('-10'))).status).toBe(400);
    expect((await post('/api/payments/orders', order('abc'))).status).toBe(400);
  });

  it('rejects malformed or invalid order IDs', async () => {
    const { post } = setup({ paypal: new FakePayPal() });
    expect((await post('/api/payments/orders/bad!id/capture', {})).status).toBe(400);
    expect((await post('/api/payments/orders/bad!id/cancel', {})).status).toBe(400);
  });

  it('fails capture when PayPal returns an amount mismatch', async () => {
    const pp = new FakePayPal();
    const { post, deps } = setup({ paypal: pp });
    const { orderId, paymentId } = (await post('/api/payments/orders', order('20'))).body as {
      orderId: string;
      paymentId: string;
    };
    pp.approve(orderId);
    // Tamper with the amount in PayPal's response to simulate manipulated transaction
    pp.orders.get(orderId)!.amount = { currency_code: 'USD', value: '99.00' };
    const r = await post(`/api/payments/orders/${orderId}/capture`, {});
    expect(r.status).toBe(200);
    const rec = await deps.paymentStore.get(paymentId);
    expect(rec?.state).toBe('FAILED');
    expect(rec?.lastError).toContain('does not match the reviewed amount');
  });

  it('refuses live payments in this build', async () => {
    const { post } = setup({ paypal: new FakePayPal(), env: { PAYPAL_ENVIRONMENT: 'live' } });
    const { status } = await post('/api/payments/orders', order());
    expect(status).toBe(403);
  });

  it('maps an instrument decline to a clear, non-success result', async () => {
    const pp = new FakePayPal();
    const { post } = setup({ paypal: pp });
    const { orderId } = (await post('/api/payments/orders', order())).body as { orderId: string };
    pp.approve(orderId);
    pp.nextCaptureIssue = 'INSTRUMENT_DECLINED';
    const r = await post(`/api/payments/orders/${orderId}/capture`, {});
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toBe('INSTRUMENT_DECLINED');
  });

  it('verifies webhooks, processes each event once, and never downgrades a capture', async () => {
    const pp = new FakePayPal();
    const { post, req, deps } = setup({ paypal: pp });
    const { orderId, paymentId } = (await post('/api/payments/orders', order())).body as {
      orderId: string;
      paymentId: string;
    };
    const hook = (
      id: string,
      type: string,
      resource: Record<string, unknown>,
      sig = 'valid-signature',
    ) =>
      req('/api/paypal/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'paypal-auth-algo': 'SHA256withRSA',
          'paypal-cert-url': 'https://api.sandbox.paypal.com/v1/notifications/certs/CERT',
          'paypal-transmission-id': `tx-${id}`,
          'paypal-transmission-sig': sig,
          'paypal-transmission-time': '2026-10-14T11:30:00Z',
        },
        body: JSON.stringify({ id, event_type: type, resource }),
      });
    const bad = await hook('WH-0', 'PAYMENT.CAPTURE.COMPLETED', { id: 'CAPX' }, 'forged');
    expect(bad.status).toBe(401);

    const completed = {
      id: 'CAP123',
      status: 'COMPLETED',
      custom_id: paymentId,
      supplementary_data: { related_ids: { order_id: orderId } },
    };
    const r1 = await hook('WH-1', 'PAYMENT.CAPTURE.COMPLETED', completed);
    expect(await r1.json()).toEqual({
      status: 'processed',
      eventType: 'PAYMENT.CAPTURE.COMPLETED',
    });
    const r2 = await hook('WH-1', 'PAYMENT.CAPTURE.COMPLETED', completed);
    expect(await r2.json()).toEqual({
      status: 'duplicate',
      eventType: 'PAYMENT.CAPTURE.COMPLETED',
    });
    // A late "approved" event must not downgrade CAPTURED.
    await hook('WH-2', 'CHECKOUT.ORDER.APPROVED', { id: orderId, status: 'APPROVED' });
    const rec = await deps.paymentStore.get(paymentId);
    expect(rec?.state).toBe('CAPTURED');
    expect(rec?.captureId).toBe('CAP123');
  });

  const webhookRequest = (id: string, type: string, resource: Record<string, unknown>) =>
    ({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'paypal-auth-algo': 'SHA256withRSA',
        'paypal-cert-url': 'https://api.sandbox.paypal.com/v1/notifications/certs/CERT',
        'paypal-transmission-id': `tx-${id}`,
        'paypal-transmission-sig': 'valid-signature',
        'paypal-transmission-time': '2026-10-14T11:30:00Z',
      },
      body: JSON.stringify({ id, event_type: type, resource }),
    }) satisfies RequestInit;

  it('handles a webhook again after its processing failed instead of dropping it', async () => {
    const store = new MemoryPaymentStore();
    let failNext = false;
    const flaky: PaymentStore = Object.assign(Object.create(store) as PaymentStore, {
      getByOrderId: async (orderId: string) => {
        if (failNext) {
          failNext = false;
          throw new Error('database unreachable');
        }
        return store.getByOrderId(orderId);
      },
    });
    const { post, req } = setup({ paypal: new FakePayPal(), paymentStore: flaky });
    const { orderId, paymentId } = (await post('/api/payments/orders', order())).body as {
      orderId: string;
      paymentId: string;
    };
    const resource = {
      id: 'CAP777',
      status: 'COMPLETED',
      custom_id: paymentId,
      supplementary_data: { related_ids: { order_id: orderId } },
    };
    failNext = true;
    const first = await req(
      '/api/paypal/webhook',
      webhookRequest('WH-R1', 'PAYMENT.CAPTURE.COMPLETED', resource),
    );
    expect(first.status).toBe(500); // PayPal will retry
    const retry = await req(
      '/api/paypal/webhook',
      webhookRequest('WH-R1', 'PAYMENT.CAPTURE.COMPLETED', resource),
    );
    expect(await retry.json()).toMatchObject({ status: 'processed' });
    expect((await store.get(paymentId))?.state).toBe('CAPTURED');
    const again = await req(
      '/api/paypal/webhook',
      webhookRequest('WH-R1', 'PAYMENT.CAPTURE.COMPLETED', resource),
    );
    expect(await again.json()).toMatchObject({ status: 'duplicate' });
  });

  it('answers 409 while another delivery of the same event is being processed', async () => {
    const store = new MemoryPaymentStore();
    const { post, req } = setup({ paypal: new FakePayPal(), paymentStore: store });
    const { orderId } = (await post('/api/payments/orders', order())).body as { orderId: string };
    const resource = { id: orderId, status: 'APPROVED' };
    expect(await store.claimWebhook('WH-L1')).toBe('claimed'); // in flight elsewhere
    const r = await req(
      '/api/paypal/webhook',
      webhookRequest('WH-L1', 'CHECKOUT.ORDER.APPROVED', resource),
    );
    expect(r.status).toBe(409);
  });

  it('a webhook decided on a stale read cannot overwrite a concurrent capture', async () => {
    const store = new MemoryPaymentStore();
    let stale = false;
    // The webhook's read returns the record as it was before capture() (another isolate).
    const racing: PaymentStore = Object.assign(Object.create(store) as PaymentStore, {
      getByOrderId: async (orderId: string) => {
        const r = await store.getByOrderId(orderId);
        return r && stale ? { ...r, state: 'CREATED' as const, captureId: null } : r;
      },
    });
    const pp = new FakePayPal();
    const { post, req } = setup({ paypal: pp, paymentStore: racing });
    const { orderId, paymentId } = (await post('/api/payments/orders', order())).body as {
      orderId: string;
      paymentId: string;
    };
    pp.approve(orderId);
    expect((await post(`/api/payments/orders/${orderId}/capture`, {})).status).toBe(200);
    stale = true;
    const r = await req(
      '/api/paypal/webhook',
      webhookRequest('WH-S1', 'CHECKOUT.ORDER.APPROVED', { id: orderId, status: 'APPROVED' }),
    );
    expect(r.status).toBe(200);
    const rec = await store.get(paymentId);
    expect(rec?.state).toBe('CAPTURED');
    expect(rec?.captureId).not.toBeNull();
  });
});

describe('database configuration never leaks credentials', () => {
  const PASSWORD = 'S3cretPassw0rd';
  it.each([
    [`psql 'postgresql://worldlens_app:${PASSWORD}@ep-x-pooler.us-east-2.aws.neon.tech/neondb'`],
    [`postgresql://worldlens_app:ab/${PASSWORD}@ep-x-pooler.us-east-2.aws.neon.tech/neondb`],
    [`postgresql://app:${PASSWORD}@db.example.org/worldlens`],
  ])('reports a fixed reason for %#', async (url) => {
    const { json } = setup({ env: { DATABASE_URL: url } });
    const health = await json('/api/health');
    const text = JSON.stringify(health.body);
    expect(text).not.toContain(PASSWORD);
    const db = (
      health.body.providers as Array<{ name: string; state: string; lastError: string }>
    ).find((p) => p.name === 'database');
    expect(db?.state).toBe('down');
    expect(db?.lastError).toMatch(/DATABASE_URL/);
    expect(health.body.repository).toBe('memory');
  });

  it('only Neon hosts go to the Neon HTTP driver', () => {
    expect(
      classifyDatabaseUrl('postgresql://u:p@ep-a-pooler.eu-central-1.aws.neon.tech/db').kind,
    ).toBe('neon');
    expect(classifyDatabaseUrl("'postgresql://u:p@ep-a.us-east-2.aws.neon.tech/db'").kind).toBe(
      'neon',
    );
    expect(classifyDatabaseUrl('postgresql://u:p@LOCALHOST:5432/db').kind).toBe('local');
    expect(classifyDatabaseUrl('postgres://u:p@127.0.0.2/db').kind).toBe('local');
    expect(classifyDatabaseUrl('postgresql://u:p@neon.tech.evil.example/db').kind).toBe('other');
    expect(classifyDatabaseUrl('https://u:p@ep-a.aws.neon.tech/db').kind).toBe('invalid');
  });

  it('redacts connection strings from driver errors', () => {
    const driverMessage = `Database connection string provided to neon() is not a valid URL (connection string: 'postgresql://worldlens_app:${PASSWORD}@ep-x.aws.neon.tech/neondb')`;
    expect(redactSecrets(driverMessage)).not.toContain(PASSWORD);
    expect(redactSecrets(`fetch https://user:${PASSWORD}@example.org/x failed`)).not.toContain(
      PASSWORD,
    );
    // API keys and bearer tokens, which provider errors can quote back.
    const googleKey = 'AIzaSyA1234567890abcdefghijklmnopqrstuv';
    expect(redactSecrets(`key ${googleKey} is invalid`)).toBe('key [redacted] is invalid');
    expect(redactSecrets('Authorization: Bearer sometoken123')).toBe(
      'Authorization: Bearer [redacted]',
    );
    expect(redactSecrets('sk-ant-api03-abcdefghijklmnopqrstuv')).toBe('[redacted]');
    expect(describeDbError(new Error(driverMessage)).message).not.toContain(PASSWORD);
    const sqlError = Object.assign(new Error('permission denied for table events'), {
      code: '42501',
    });
    expect(describeDbError(sqlError).message).toBe(
      'permission denied for table events (SQLSTATE 42501)',
    );
  });
});

describe('border selection never extrapolates silently', () => {
  it('chooses exact, nearby, modern or unavailable explicitly', () => {
    const exact = selectBorderSnapshot(utcMs(1815, 6, 18));
    expect(exact).toMatchObject({ available: true, snapshotYear: 1815, gapYears: 0 });
    const near = selectBorderSnapshot(utcMs(1933));
    expect(near).toMatchObject({ available: true, snapshotYear: 1930, gapYears: 3 });
    expect(selectBorderSnapshot(utcMs(1975)).available).toBe(false);
    expect(
      selectBorderSnapshot(utcMs(1975)).available === false && selectBorderSnapshot(utcMs(1975)),
    ).toMatchObject({
      reason: expect.stringContaining('does not extrapolate'),
    });
    expect(selectBorderSnapshot(utcMs(2020))).toMatchObject({
      available: true,
      source: 'natural-earth',
    });
  });
  it('loads border snapshots one at a time, and only once per year and detail', async () => {
    let running = 0;
    let most = 0;
    const loads: string[] = [];
    const fetchImpl = (async (url: string | Request) => {
      loads.push(String(url));
      running++;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return new Response(
        JSON.stringify({
          features: [
            {
              properties: { NAME: 'Testland' },
              geometry: {
                type: 'MultiPolygon',
                coordinates: [
                  [
                    [
                      [0, 0],
                      [1, 0],
                      [1, 1],
                      [0, 1],
                      [0, 0],
                    ],
                  ],
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;
    const p = new HistoricalBordersProvider(
      'https://example.invalid/',
      new ProviderHealth(),
      fetchImpl,
    );
    const asked = [
      p.snapshot(1914, 'low'),
      p.snapshot(1938, 'low'),
      p.snapshot(1914, 'low'),
      p.snapshot(1945, 'high'),
    ];
    const results = await Promise.all(asked);
    expect(most).toBe(1);
    expect(loads).toHaveLength(3);
    // A MultiPolygon passes the geometry check (it is chosen by type).
    for (const r of results) expect(r[0]?.geometry.type).toBe('MultiPolygon');
  });

  it('processes and simplifies snapshot features, marking them APPROXIMATE', () => {
    const p = new HistoricalBordersProvider('https://example.invalid/', new ProviderHealth());
    const feats = p.process(
      {
        features: [
          {
            properties: { NAME: 'Testland', BORDERPRECISION: 3 },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                  [0.5, 1.0001],
                  [0, 1],
                  [0, 0],
                ],
              ],
            },
          },
          {
            properties: { NAME: '' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
          },
          { properties: { NAME: 'Broken' }, geometry: null },
        ],
      },
      0.01,
    );
    expect(feats).toHaveLength(1);
    expect(feats[0]!.properties.certainty).toBe('APPROXIMATE');
    expect(feats[0]!.properties.datasetPrecision).toBe(3);
  });
});

describe('Wikimedia Commons image URLs', () => {
  it('recognises Commons files on both upload and thumb hosts', () => {
    expect(
      commonsFileFromUrl(
        'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/FullMoon2010.jpg/330px-FullMoon2010.jpg',
      ),
    ).toBe('File:FullMoon2010.jpg');
    expect(
      commonsFileFromUrl(
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/A_Man_on_the_Moon%2C_AS11-40-5903_%28cropped%29.jpg/330px-A_Man_on_the_Moon.jpg?utm_source=en.wikipedia.org',
      ),
    ).toBe('File:A_Man_on_the_Moon,_AS11-40-5903_(cropped).jpg');
    expect(
      commonsFileFromUrl(
        'https://upload.wikimedia.org/wikipedia/commons/b/b8/Treaty.jpg?utm_source=en.wikipedia.org',
      ),
    ).toBe('File:Treaty.jpg');
  });
  it('rejects non-Commons (possibly non-free) images', () => {
    expect(
      commonsFileFromUrl(
        'https://thumb.wikimedia.org/wikipedia/en/thumb/b/ba/Eiffel_Tower_logo.svg/330px-Eiffel_Tower_logo.svg.png',
      ),
    ).toBeNull();
    expect(commonsFileFromUrl('https://example.com/wikipedia/commons/a/ab/X.jpg')).toBeNull();
  });
});

describe('reading live news on demand (/api/ingest/run)', () => {
  const run = (path: string, token?: string) =>
    setup({ env: { INGEST_TOKEN: 'secret-token', GDELT_ENABLED: 'false' } }).json(path, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

  it('needs the token', async () => {
    expect((await run('/api/ingest/run')).status).toBe(401);
    expect((await run('/api/ingest/run', 'wrong')).status).toBe(401);
  });

  it('?wait=0 answers at once and carries on in the background (for a scheduler)', async () => {
    const r = await run('/api/ingest/run?wait=0', 'secret-token');
    expect(r.status).toBe(202);
    expect(r.body).toMatchObject({ ok: true, started: true });
    expect((await run('/api/ingest/run', 'secret-token')).status).toBe(200);
  });
});

describe('a marked city’s limits (/api/geo/city)', () => {
  const nominatim = (city: string) =>
    readFileSync(
      path.join(import.meta.dirname, 'providers', '__fixtures__', 'nominatim', `${city}.json`),
      'utf8',
    );
  /** OpenStreetMap's search, answering from saved replies; anything else is not found. */
  const world = (o: { down?: boolean } = {}) => {
    const asked: URL[] = [];
    const fetchImpl = (async (input: string | Request) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      asked.push(url);
      if (o.down) return new Response('busy', { status: 503 });
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const known = ['lyon', 'timbuktu', 'paris'].includes(q);
      return new Response(known ? nominatim(q) : '[]', { status: 200 });
    }) as typeof fetch;
    const cities = new CityBoundaryProvider({
      enabled: true,
      baseUrl: 'https://nominatim.test',
      userAgent: 'WorldLens-test/1.0',
      fetchImpl,
      now: () => NOW,
      minGapMs: 0,
    });
    return { asked, cities };
  };
  type Answer = {
    status: string;
    attribution: string;
    licence?: string;
    copyright?: string;
    city?: { name: string; osm: string; boundary: { osm: string; lines: number[][][] } | null };
  };
  const app = (cities: CityBoundaryProvider) => {
    const deps = createDeps(
      { GDELT_ENABLED: 'false', CITY_BOUNDARIES_ENABLED: 'true' },
      { now: () => NOW, cities, fetchImpl: offlineFetch },
    );
    const a = createApp(deps);
    return async (query: string) => {
      const r = await a.request(`/api/geo/city?${query}`);
      return { status: r.status, body: (await r.json()) as Answer, headers: r.headers };
    };
  };

  it('a city with its boundary, kept for a day; OpenStreetMap is credited', async () => {
    const { asked, cities } = world();
    const get = app(cities);
    const lyon = await get('name=Lyon&lat=45.76&lon=4.83');
    expect(lyon.status).toBe(200);
    expect(lyon.body).toMatchObject({
      status: 'found',
      attribution: '© OpenStreetMap contributors',
      licence: 'ODbL 1.0',
      copyright: 'https://www.openstreetmap.org/copyright',
      city: { name: 'Lyon', osm: 'relation/120965', boundary: { osm: 'relation/120965' } },
    });
    expect(lyon.body.city!.boundary!.lines[0]!.length).toBeGreaterThanOrEqual(4);
    expect(lyon.headers.get('cache-control')).toBe('public, max-age=86400');
    // What crosses the network is what the browser checks it against.
    expect(CityLookupSchema.safeParse(lyon.body).success).toBe(true);
    // The known place went along, so the right "Paris" comes back: the one in Texas.
    const paris = await get('name=Paris&lat=33.66&lon=-95.56');
    expect(paris.body.city).toMatchObject({ osm: 'relation/115357' });
    expect(asked[1]!.searchParams.get('viewbox')).toBe('-97.56,35.66,-93.56,31.66');
    // Asked again: answered from memory.
    await get('name=Lyon&lat=45.76&lon=4.83');
    expect(asked).toHaveLength(2);
  });

  it('a city OpenStreetMap has as a point only has no boundary; no such city is "none"', async () => {
    const get = app(world().cities);
    const timbuktu = await get('name=Timbuktu');
    expect(timbuktu.body).toMatchObject({ status: 'found', city: { boundary: null } });
    const none = await get('name=Atlantis');
    expect(none.body.status).toBe('none');
    expect(none.headers.get('cache-control')).toBe('public, max-age=3600');
  });

  it('cannot look: "unavailable", never cached — and never a guess', async () => {
    const down = await app(world({ down: true }).cities)('name=Lyon');
    expect(down.status).toBe(200);
    expect(down.body.status).toBe('unavailable');
    expect(down.body.city).toBeUndefined();
    expect(down.headers.get('cache-control')).toBe('no-store');
  });

  it('is off until whoever runs the app turns it on: then nothing is asked of OpenStreetMap', async () => {
    const asked: string[] = [];
    const fetchImpl = (async (input: string | Request) => {
      asked.push(typeof input === 'string' ? input : input.url);
      return new Response(nominatim('lyon'), { status: 200 });
    }) as typeof fetch;
    // Not set, set to anything but "true", or set with an address that is none: off.
    for (const env of [
      {},
      { CITY_BOUNDARIES_ENABLED: 'false' },
      { CITY_BOUNDARIES_ENABLED: 'yes' },
      { CITY_BOUNDARIES_ENABLED: 'true', NOMINATIM_BASE_URL: 'not a url' },
    ]) {
      const off = setup({ env, fetchImpl });
      const r = await off.json<Answer>('/api/geo/city?name=Lyon');
      expect(r.status).toBe(200);
      // Said to be off, so the browser neither waits for limits nor asks again.
      expect(r.body).toMatchObject({ status: 'unavailable', off: true });
      expect(r.headers.get('cache-control')).toBe('no-store');
      expect(off.deps.health.get('openstreetmap').state).toBe('unconfigured');
    }
    expect(asked).toEqual([]);
    // Turned on: asked of the server named, as the app named.
    const on = setup({
      env: {
        CITY_BOUNDARIES_ENABLED: 'true',
        NOMINATIM_BASE_URL: 'https://nominatim.example.org',
        NOMINATIM_USER_AGENT: 'Example/1.0 (ops@example.org)',
      },
      fetchImpl,
    });
    expect((await on.json<Answer>('/api/geo/city?name=Lyon')).body.status).toBe('found');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^https:\/\/nominatim\.example\.org\/search\?q=Lyon&/);
    expect(on.deps.config.cities.userAgent).toBe('Example/1.0 (ops@example.org)');
  });

  it('refuses a missing or oversized name and bad coordinates, and limits how often it is asked', async () => {
    const get = app(world().cities);
    expect((await get('')).status).toBe(400);
    expect((await get('name=%20%20')).status).toBe(400);
    expect((await get(`name=${'x'.repeat(81)}`)).status).toBe(400);
    expect((await get('name=Lyon&lat=95&lon=4')).status).toBe(400);
    expect((await get('name=Lyon&lat=abc&lon=4')).status).toBe(400);
    // A number is digits ("" is not 0), and a place is both of them or neither.
    expect((await get('name=Lyon&lat=&lon=')).status).toBe(400);
    expect((await get('name=Lyon&lat=45.76')).status).toBe(400);
    // Only what can be a place's name goes on to OpenStreetMap: no addresses of the web, no
    // mark-up, no lists.
    const { asked, cities } = world();
    const strict = app(cities);
    for (const name of [
      'https://example.org/x',
      'Lyon<script>',
      'a@b.c',
      'Lyon; DROP',
      'one, two, three, four',
      'Lyon?x=1',
    ])
      expect((await strict(`name=${encodeURIComponent(name)}`)).status, name).toBe(400);
    expect(asked).toEqual([]);
    // Names as the world writes them are names.
    for (const name of [
      "Saint-Jean-d'Angély",
      'Washington, D.C.',
      '東京',
      'Ürümqi',
      '6th of October',
    ])
      expect((await strict(`name=${encodeURIComponent(name)}`)).status, name).toBe(200);
    // Twenty a minute from one client (time stands still in this test).
    const limited = app(world().cities);
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await limited('name=Lyon')).status);
    expect(statuses.slice(0, 20).every((s) => s === 200)).toBe(true);
    expect(statuses[20]).toBe(429);
  });

  it('takes every name a mark can carry: unseen marks dropped, a slash allowed', async () => {
    const get = app(world().cities);
    for (const name of ['Granada\u200e', 'Londonderry/Derry'])
      expect((await get(`name=${encodeURIComponent(name)}`)).status, name).toBe(200);
    // Every city of the globe's own names (the browser asks by them).
    const { places } = JSON.parse(
      readFileSync(
        path.join(import.meta.dirname, '..', '..', 'web', 'public', 'data', 'places', 'names.json'),
        'utf8',
      ),
    ) as { places: [string, string, number, number, number, string][] };
    const refused = places
      .filter((p) => p[5] === 'C' || p[5] === 'c')
      .map((p) => p[1])
      .filter((name) => !CityRouteQuery.safeParse({ name }).success);
    expect(refused).toEqual([]);
  });

  it('limits one client across requests — also where the app is built anew for each (the Worker)', async () => {
    const deps = createDeps(
      { GDELT_ENABLED: 'false', CITY_BOUNDARIES_ENABLED: 'true' },
      { now: () => NOW, fetchImpl: offlineFetch },
    );
    const statuses: number[] = [];
    // As the Worker does: createApp for every request, with the isolate's dependencies.
    for (let i = 0; i < 21; i++)
      statuses.push((await createApp(deps).request('/api/geo/city?name=Lyon')).status);
    expect(statuses.filter((s) => s === 429)).toHaveLength(1);
  });
});
