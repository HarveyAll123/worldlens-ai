/**
 * WorldLens API (Hono). Runs on Cloudflare Workers (src/index.ts) and on Node for local
 * development and end-to-end tests (src/node-server.ts).
 */
import { registerAccountRoutes, signedInUser } from './auth/account-routes';
import { personalContext } from './ai/personal';
import { Hono, type Context } from 'hono';
import { redactSecrets } from './lib/redact';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { cors } from 'hono/cors';
import { z, ZodError } from 'zod';
import {
  CreatePaymentRequestSchema,
  EventKindSchema,
  IdSchema,
  IsoInstantSchema,
  MAX_EVENTS_PER_REQUEST,
  OSM_ATTRIBUTION,
  OSM_COPYRIGHT_URL,
  ResolutionSchema,
  TEMPORAL_CONFIG,
  clampToNavigable,
  countRatings,
  coveragePublishers,
  isBeforeNavigable,
  isPoliticallyRelevant,
  parseBBox,
  parseIso,
  toIso,
} from '@worldlens/shared';
import {
  runAgent,
  ChatRequestSchema,
  isAgentMode,
  withForwardedEvent,
  type ChatResponse,
} from './ai/agent';
import { aiClusterSummary, aiFraming, heuristicFraming } from './ai/framing';
import { runOfflineAssistant } from './ai/offline';
import { NewsBatch } from './ai/news-spectrum';
import { AiUnavailableError } from './ai/provider';
import { CITY_LOOKUPS_PER_ANSWER, type ToolContext } from './ai/tools-impl';
import { AI_HEALTH_NAME, type AppDeps } from './deps';
import { clientKey } from './lib/ratelimit';
import { describePublishers } from './data/publishers';
import { PaymentError } from './payments/service';
import { selectBorderSnapshot, type BorderDetail } from './providers/borders';
import { runCombinedIngestion, type CombinedRun, type IngestionSource } from './pipeline/ingest';
import { normalizeGdelt, normalizeRss } from './pipeline/normalize';
import type { RssItem } from './providers/rss';

type Defer = (p: Promise<unknown>) => void;

/** A number as digits, not whatever turns into one ("" would be 0). */
const Decimal = z
  .string()
  .regex(/^-?\d{1,3}(\.\d{1,8})?$/, 'Expected a number')
  .transform(Number);
/**
 * What may be asked of the city lookup: a place name — letters of any script, digits, spaces
 * and the few marks names carry, with at most two commas ("City, Region, Country") — and,
 * together or not at all, where it is. Nothing else is passed on to OpenStreetMap.
 */
export const CityRouteQuery = z
  .object({
    name: z
      .string()
      // Marks that are not seen (a left-to-right mark in "Granada") are no part of a name.
      .transform((s) => s.replace(/\p{Cf}/gu, '').trim())
      .pipe(
        z
          .string()
          .min(1)
          .max(80)
          .regex(/^[\p{L}\p{M}\p{N} .,'’()/-]+$/u, 'Not a place name')
          .refine((s) => s.split(',').length <= 3, 'Not a place name'),
      ),
    lat: Decimal.pipe(z.number().min(-90).max(90)).optional(),
    lon: Decimal.pipe(z.number().min(-180).max(180)).optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lon === undefined), 'lat and lon go together');
type AppEnv = { Variables: { defer: Defer } };

const LIVE_REFRESH_MS = 15 * 60_000;

/**
 * GDELT discovery. Default: the 15-minute GKG files (headlines matching the query terms);
 * with GDELT_SOURCE=api, several spaced DOC API queries merged into one batch.
 */
function gdeltSource(deps: AppDeps): IngestionSource {
  return {
    name: 'gdelt',
    fetch: async () => {
      if (deps.gdeltFiles) return deps.gdeltFiles.fetchLatest(deps.config.gdelt.queries);
      const all: unknown[] = [];
      const failures: Error[] = [];
      for (const [i, q] of deps.config.gdelt.queries.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, 5500));
        try {
          all.push(...(await deps.news!.fetchRecent(q, { timespan: '24h', maxRecords: 75 })));
        } catch (err) {
          failures.push(err instanceof Error ? err : new Error(String(err)));
        }
      }
      // Only report the source as failed when every query failed.
      if (all.length === 0 && failures.length > 0) throw failures[0];
      return all;
    },
    normalize: (raw) => normalizeGdelt(raw as Parameters<typeof normalizeGdelt>[0]),
  };
}

/** Named publishers. A total feed failure throws so the source reports as failed. */
function rssSource(deps: AppDeps): IngestionSource {
  return {
    name: 'rss',
    fetch: async () => {
      const { items, errors } = await deps.rss!.fetchRecent({ maxItems: 30 });
      if (items.length === 0 && errors.length > 0) throw new Error(errors[0]);
      return items;
    },
    normalize: (raw, nowMs) => normalizeRss(raw as RssItem[], nowMs),
  };
}

/** Refresh live news in the background (never blocks a request). */
export function refreshLiveNews(deps: AppDeps, force = false): Promise<CombinedRun | null> {
  if (!deps.news && !deps.gdeltFiles && !deps.rss) return Promise.resolve(null);
  const status = deps.repo.liveNewsStatus();
  const stale =
    !status.lastIngestedAt || deps.now() - Date.parse(status.lastIngestedAt) > LIVE_REFRESH_MS;
  if (!force && !stale) return Promise.resolve(null);
  return deps.ingestFlight.run('live', async () => {
    // Another instance (the Worker's cron) stored news recently: load it from the database
    // rather than reading GDELT again here. The cron itself always ingests (force).
    if (!force) {
      const stored = await deps.repo.latestIngestionMs?.(deps.now());
      if (stored && deps.now() - stored < LIVE_REFRESH_MS) {
        await deps.repo.hydrateLive?.(deps.now());
        return null;
      }
    }
    const sources: IngestionSource[] = [];
    if (deps.news || deps.gdeltFiles) sources.push(gdeltSource(deps));
    if (deps.rss) sources.push(rssSource(deps));
    // One run, one merge, one replaceLiveNews: a story covered by both providers is one cluster.
    const { events, run } = await runCombinedIngestion({
      sources,
      health: deps.health,
      nowMs: deps.now(),
      fallback: deps.ingestFallback,
    });
    // Optional cheap-tier summaries for the most-covered clusters (headlines only, cached, budgeted).
    if (deps.ai.available) {
      const top = [...events].sort((a, b) => b.event.sourceCount - a.event.sourceCount).slice(0, 8);
      for (const b of top) {
        if (!deps.budget.canSpend() || b.articles.length < 2) continue;
        try {
          const s = await aiClusterSummary(
            b.articles.map((a) => a.headline),
            { provider: deps.ai, budget: deps.budget },
          );
          if (s) {
            b.event.summary = s.summary;
            b.event.whyItMatters = s.whyItMatters;
            b.event.provenance = {
              ...b.event.provenance,
              note: `${b.event.provenance.note ?? ''} Summary generated by ${deps.ai.modelFor('fast')} from headlines only; may be incomplete.`.trim(),
            };
          }
        } catch (err) {
          deps.health.fail(AI_HEALTH_NAME[deps.config.ai.provider], err);
          break;
        }
      }
    }
    await deps.repo.replaceLiveNews(events, deps.now());
    const rec = deps.repo as unknown as { recordIngestionRun?: (r: unknown) => Promise<void> };
    await rec.recordIngestionRun?.(run);
    return run;
  });
}

export function createApp(deps: AppDeps, defaults: { defer?: Defer } = {}) {
  const app = new Hono<AppEnv>();
  const {
    ai: aiLimiter,
    pay: payLimiter,
    read: readLimiter,
    pastSearch: pastSearchLimiter,
    city: cityLimiter,
  } = deps.limits;

  app.use('*', async (c, next) => {
    c.set(
      'defer',
      defaults.defer ?? ((p) => void p.catch((err: unknown) => console.error('[deferred]', err))),
    );
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('X-Frame-Options', 'DENY');
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    c.header('Cross-Origin-Resource-Policy', 'same-site');
    if (new URL(c.req.url).protocol === 'https:')
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  });

  app.use(
    '/api/*',
    cors({
      origin: (origin) => (deps.config.allowedOrigins.includes(origin) ? origin : null),
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
      // Account sessions are cookies.
      credentials: true,
      maxAge: 600,
    }),
  );

  app.use('/api/*', async (c, next) => {
    if (c.req.path === '/api/paypal/webhook') return next();
    const r = readLimiter.take(clientKey(c.req.raw.headers));
    if (!r.ok)
      return c.json({ error: 'RATE_LIMITED', message: 'Too many requests.' }, 429, {
        'Retry-After': String(r.retryAfterS),
      });
    return next();
  });

  app.onError((err, c) => {
    // e.g. a route's own body limit: its 413, not a 500 with a logged stack trace.
    if (err instanceof HTTPException) return err.getResponse();
    if (err instanceof PaymentError)
      return c.json({ error: err.code, message: err.message }, err.status);
    if (err instanceof ZodError)
      return c.json(
        { error: 'INVALID_REQUEST', message: err.issues[0]?.message ?? 'Invalid request' },
        400,
      );
    console.error(
      '[api] unhandled',
      redactSecrets(err instanceof Error ? (err.stack ?? err.message) : String(err)),
    );
    return c.json({ error: 'INTERNAL', message: 'Something went wrong.' }, 500);
  });

  const now = () => deps.now();

  // Why the AI answered offline (a refused key, a spent quota…): logged once per reason, and
  // again at most every 10 minutes, so the host's logs show it — they used to show nothing.
  let aiLogged = { reason: '', atMs: -Infinity };
  const logAiUnavailable = (reason: string) => {
    const t = now();
    if (reason === aiLogged.reason && t - aiLogged.atMs < 10 * 60_000) return;
    aiLogged = { reason, atMs: t };
    console.warn(`[ai] unavailable, answering offline: ${redactSecrets(reason)}`);
  };

  // No request body may exceed 2 MB (routes set tighter limits of their own; a saved chat may
  // hold 512,000 characters, up to ~1.5 MB as UTF-8). Sign-in and account routes had none: one
  // 40 MB request held about five times its size in memory.
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 2 * 1024 * 1024,
      onError: (c) =>
        c.json({ error: 'PAYLOAD_TOO_LARGE', message: 'This request is too large.' }, 413),
    }),
  );

  registerAccountRoutes(app, deps);

  /* ------------------------------------------------------------- health & config */

  app.get('/api/health', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      time: toIso(now()),
      repository: deps.repo.name,
      liveNews: deps.repo.liveNewsStatus(),
      providers: deps.health.all(),
      ai: {
        available: deps.ai.available,
        models: deps.ai.available
          ? { fast: deps.ai.modelFor('fast'), strong: deps.ai.modelFor('strong') }
          : null,
        budget: deps.budget.status(),
      },
      payments: deps.payments.publicConfig(),
    });
  });

  app.get('/api/config', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({
      temporal: {
        minNavigableYear: TEMPORAL_CONFIG.minNavigableYear,
        comingSoonLabel: TEMPORAL_CONFIG.comingSoonLabel,
      },
      ai: {
        available: deps.ai.available && !deps.budget.status().exhausted,
        // Shown on the assistant's badge ("Gemini"); no keys or quotas.
        provider: deps.ai.available ? deps.ai.name : null,
      },
      paypal: deps.payments.publicConfig(),
      // Sign-in options the web app offers (Google needs an OAuth client).
      // appUrl: Google returns only to this origin (its registered redirect URI).
      auth: {
        google: !!deps.config.auth.google,
        mail: deps.config.auth.mail.provider,
        appUrl: deps.config.publicAppUrl,
      },
      news: {
        liveProvider: deps.news || deps.gdeltFiles ? 'gdelt' : null,
        // News since 2000 (Wikipedia): the search bar lists it as its own group.
        past: !!deps.repo.searchPast,
      },
    });
  });

  /* ------------------------------------------------------------- events */

  const ListQuery = z.object({
    mode: z.enum(['live', 'historical']).default('live'),
    t: IsoInstantSchema.optional(),
    res: ResolutionSchema.default('year'),
    bbox: z.string().optional(),
    kinds: z.string().optional(),
    demo: z.enum(['0', '1']).default('1'),
    battles: z.enum(['0', '1']).default('1'),
    frontDay: z.enum(['0', '1']).default('0'),
    limit: z.coerce.number().int().min(1).max(MAX_EVENTS_PER_REQUEST).default(200),
  });

  app.get('/api/events', async (c) => {
    const q = ListQuery.parse(c.req.query());
    const nowMs = now();
    let timeMs = nowMs;
    if (q.mode === 'historical' && q.t) {
      timeMs = parseIso(q.t);
      if (isBeforeNavigable(timeMs))
        return c.json({ error: 'BEFORE_RANGE', message: TEMPORAL_CONFIG.comingSoonLabel }, 400);
      timeMs = clampToNavigable(timeMs, nowMs);
    }
    const kinds = (q.kinds ?? (q.mode === 'live' ? 'news' : 'historical,news'))
      .split(',')
      .map((k) => EventKindSchema.parse(k.trim()));
    if (q.mode === 'live') c.get('defer')(refreshLiveNews(deps));
    const result = await deps.repo.listEvents({
      mode: q.mode,
      timeMs,
      resolution: q.res,
      nowMs,
      bbox: parseBBox(q.bbox),
      kinds,
      includeDemo: q.demo === '1',
      includeBattles: q.battles === '1',
      frontDay: q.frontDay === '1',
      limit: q.limit,
    });
    c.header('Cache-Control', q.mode === 'live' ? 'no-store' : 'public, max-age=300');
    return c.json({
      ...result,
      window: { start: toIso(result.window.startMs), end: toIso(result.window.endMs) },
      live:
        q.mode === 'live'
          ? {
              ...deps.repo.liveNewsStatus(),
              provider: deps.news || deps.gdeltFiles ? 'gdelt' : null,
              state: deps.health.get('gdelt').state,
            }
          : undefined,
    });
  });

  app.get('/api/events/density', async (c) => {
    const q = z
      .object({
        from: IsoInstantSchema,
        to: IsoInstantSchema,
        bins: z.coerce.number().int().min(1).max(400).default(120),
        // The resolution the track picks at: its bars count records where that lists them.
        res: ResolutionSchema.optional(),
      })
      .parse(c.req.query());
    const counts = await deps.repo.density(parseIso(q.from), parseIso(q.to), q.bins, q.res);
    c.header('Cache-Control', 'public, max-age=3600');
    return c.json({ counts });
  });

  app.get('/api/events/:id', async (c) => {
    const e = await deps.repo.getEvent(c.req.param('id'), now());
    if (!e) return c.json({ error: 'NOT_FOUND', message: 'Event not found' }, 404);
    const actions = deps.repo.actionOptions(e);
    return c.json({ event: e, actions });
  });

  app.get('/api/events/:id/sources', async (c) => {
    const id = c.req.param('id');
    const e = await deps.repo.getEvent(id, now());
    if (!e) return c.json({ error: 'NOT_FOUND', message: 'Event not found' }, 404);
    const articles = await deps.repo.getArticles(e.id, now());
    // Coverage includes publishers beyond the article preview, with provenance for each rating.
    const { sources: profiles, places } = await describePublishers(
      await deps.repo.getSources(
        articles.map((a) => a.sourceId),
        e.id,
      ),
      deps.publishers,
    );
    const sources = coveragePublishers({ sources: profiles, articles, isDemo: e.isDemo });
    const perspectives = {
      byRating: isPoliticallyRelevant(e) ? countRatings(sources) : {},
      byCountry: count(
        sources.map((s) => places[s.id]?.name ?? s.nationalPerspective ?? 'Unknown'),
      ),
      byType: count(sources.map((s) => s.sourceType)),
    };
    return c.json({ eventId: id, isDemo: e.isDemo, articles, sources, perspectives, places });
  });

  // A publisher can contribute to the spectrum even when all its articles are older
  // than the event preview. Page within that publisher's coverage of this event.
  const PublisherQuery = z.object({
    sourceId: IdSchema,
    offset: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int()).default(0),
  });
  app.get('/api/events/:id/articles', async (c) => {
    const id = IdSchema.parse(c.req.param('id'));
    const query = PublisherQuery.parse(c.req.query());
    const nowMs = now();
    const event = await deps.repo.getEvent(id, nowMs);
    if (!event) return c.json({ error: 'NOT_FOUND', message: 'Event not found' }, 404);
    const size = 20;
    const rows = await deps.repo.getArticles(event.id, nowMs, { ...query, limit: size + 1 });
    return c.json({ articles: rows.slice(0, size), hasMore: rows.length > size });
  });

  app.get('/api/events/:id/context', async (c) => {
    const related = await deps.repo.getRelated(c.req.param('id'), now());
    return c.json({ related });
  });

  app.post('/api/news/spectrum', bodyLimit({ maxSize: 4096 }), async (c) => {
    const { ids } = NewsBatch.parse(await c.req.json());
    const readings = await deps.newsSpectrum.read(
      ids,
      deps,
      () => aiLimiter.take(`spectrum:${clientKey(c.req.raw.headers)}`).ok,
    );
    return c.json({ readings });
  });

  app.post('/api/events/:id/framing', async (c) => {
    const id = c.req.param('id');
    const e = await deps.repo.getEvent(id, now());
    if (!e) return c.json({ error: 'NOT_FOUND', message: 'Event not found' }, 404);
    const articles = (await deps.repo.getArticles(e.id, now())).filter(
      (a) => !id.startsWith('wnews-') || a.origin === 'wikipedia-citation',
    );
    const sources = await deps.repo.getSources(articles.map((a) => a.sourceId));
    if (articles.length < 2) {
      return c.json({
        framing: null,
        message: 'At least two articles are needed to compare framing.',
      });
    }
    const useAi =
      deps.ai.available &&
      deps.budget.canSpend() &&
      aiLimiter.take(`framing:${clientKey(c.req.raw.headers)}`).ok;
    if (useAi) {
      try {
        return c.json({
          framing: await aiFraming(id, articles, sources, e.isDemo, {
            provider: deps.ai,
            budget: deps.budget,
          }),
        });
      } catch (err) {
        deps.health.fail(AI_HEALTH_NAME[deps.config.ai.provider], err);
      }
    }
    return c.json({ framing: heuristicFraming(id, articles, sources, e.isDemo) });
  });

  /* ------------------------------------------------------------- history & geo */

  app.get('/api/history/wikipedia', async (c) => {
    const title = z.string().min(1).max(300).parse(c.req.query('title'));
    try {
      const summary = await deps.wikipedia.summary(title);
      c.header('Cache-Control', 'public, max-age=86400');
      return c.json({ summary, available: true });
    } catch {
      return c.json({
        summary: null,
        available: false,
        message: 'Wikipedia is unavailable right now; showing WorldLens’s own summary.',
      });
    }
  });

  app.get('/api/geo/borders', async (c) => {
    const q = z
      .object({ t: IsoInstantSchema, detail: z.enum(['low', 'medium', 'high']).default('low') })
      .parse(c.req.query());
    const ms = parseIso(q.t);
    if (isBeforeNavigable(ms))
      return c.json({ selection: { available: false, reason: TEMPORAL_CONFIG.comingSoonLabel } });
    const selection = selectBorderSnapshot(ms);
    if (!selection.available || selection.source === 'natural-earth') {
      c.header('Cache-Control', 'public, max-age=3600');
      return c.json({ selection, features: null });
    }
    try {
      const features = await deps.borders.snapshot(
        selection.snapshotYear!,
        q.detail as BorderDetail,
      );
      c.header('Cache-Control', 'public, max-age=86400');
      return c.json({ selection, features });
    } catch {
      return c.json({
        selection: {
          available: false,
          requestedYear: selection.requestedYear,
          reason: 'Historical border dataset is unreachable right now.',
        },
        features: null,
      });
    }
  });

  /**
   * A city and its limits, for the globe's mark of it: by name — and by where it is, when the
   * globe's own place names know (so "Paris" at 33.7°N is the one in Texas). From
   * OpenStreetMap, one lookup at a time (providers/city-boundaries.ts). "unavailable" when it
   * cannot look, and a city without `boundary` when OpenStreetMap has none: a pin either way.
   */
  app.get('/api/geo/city', async (c) => {
    const q = CityRouteQuery.parse(c.req.query());
    // Switched off (the default): said so, so that the browser neither waits nor asks again.
    if (!deps.config.cities.enabled) {
      c.header('Cache-Control', 'no-store');
      return c.json({ status: 'unavailable', off: true });
    }
    const r = cityLimiter.take(clientKey(c.req.raw.headers));
    if (!r.ok)
      return c.json({ error: 'RATE_LIMITED', message: 'Too many city lookups.' }, 429, {
        'Retry-After': String(r.retryAfterS),
      });
    const at = q.lat !== undefined && q.lon !== undefined ? { lat: q.lat, lon: q.lon } : null;
    const lookup = deps.cities.find({ name: q.name, ...(at ? { at } : {}) });
    // Looked up to the end (and kept) even if the browser has gone meanwhile.
    c.get('defer')(lookup);
    const answer = await lookup;
    // A city's limits change rarely; that there is none may change sooner; a failure is not
    // to be kept at all.
    c.header(
      'Cache-Control',
      answer.status === 'found'
        ? 'public, max-age=86400'
        : answer.status === 'none'
          ? 'public, max-age=3600'
          : 'no-store',
    );
    return c.json({
      ...answer,
      attribution: OSM_ATTRIBUTION,
      licence: 'ODbL 1.0',
      copyright: OSM_COPYRIGHT_URL,
    });
  });

  app.get('/api/geo/frontlines', async (c) => {
    const q = z
      .object({ t: IsoInstantSchema, conflict: z.string().max(120).optional() })
      .parse(c.req.query());
    const lines = await deps.repo.frontlinesAt(parseIso(q.t), q.conflict);
    return c.json({
      frontlines: lines,
      note: lines.length ? undefined : 'No verified frontline geometry for this date.',
    });
  });

  app.get('/api/search', async (c) => {
    const q = z
      .object({ q: z.string().min(1).max(200), demo: z.enum(['0', '1']).default('1') })
      .parse(c.req.query());
    const results = await deps.repo.search(q.q, {
      limit: 12,
      nowMs: now(),
      includeDemo: q.demo === '1',
    });
    return c.json({ results });
  });

  /**
   * The search bar's "News since 2000": past news only, best first. Separate from /api/search so
   * the bar shows its own results at once and these (which ask Wikipedia) when they arrive.
   */
  app.get('/api/search/past', async (c) => {
    const q = z.object({ q: z.string().trim().min(3).max(200) }).parse(c.req.query());
    const repo = deps.repo;
    if (!repo.searchPast) return c.json({ results: [], available: false });
    const r = pastSearchLimiter.take(clientKey(c.req.raw.headers));
    if (!r.ok)
      return c.json({ error: 'RATE_LIMITED', message: 'Too many searches. Try again soon.' }, 429, {
        'Retry-After': String(r.retryAfterS),
      });
    try {
      const results = await repo.searchPast(q.q, { limit: 8, nowMs: now(), includeDemo: false });
      // The past changes little: the browser may reuse an answer for a few minutes.
      c.header('Cache-Control', 'private, max-age=600');
      return c.json({ results, available: true });
    } catch {
      return c.json(
        { error: 'PAST_NEWS_UNAVAILABLE', message: 'News since 2000 is unavailable right now.' },
        502,
      );
    }
  });

  /* ------------------------------------------------------------- AI */

  const toolContext = (): ToolContext => ({
    newsReading: (event, articles) => deps.newsSpectrum.lookup(event, articles, deps.ai),
    repo: deps.repo,
    borders: deps.borders,
    payments: deps.payments,
    publishers: deps.publishers,
    places: deps.places,
    // Switched off, the assistant marks only what the globe's own names have — as it always did.
    ...(deps.config.cities.enabled ? { cities: deps.cities } : {}),
    nowMs: now(),
  });

  app.post('/api/ai/chat', bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
    c.header('Cache-Control', 'no-store');
    const req = withForwardedEvent(ChatRequestSchema.parse(await c.req.json()));
    const key = clientKey(c.req.raw.headers);
    let fallbackReason: string | null = null;
    if (!deps.ai.available) fallbackReason = 'AI is not configured on this server.';
    else if (!deps.budget.canSpend()) fallbackReason = 'Daily AI budget reached.';
    else if (!aiLimiter.take(key).ok)
      fallbackReason = 'AI rate limit reached; try again in a minute.';
    // What the user's AI settings let the assistant know: recent activity, earlier chats.
    const user = await signedInUser(deps, c.req.raw.headers, c.get('defer'));
    const personal = await personalContext(deps.accounts, user, req.context.chatId);
    if (!fallbackReason) {
      try {
        const res: ChatResponse = await runAgent(req, {
          provider: deps.ai,
          budget: deps.budget,
          tools: {
            ...toolContext(),
            // City lookups (OpenStreetMap): a few per answer, finished even after it is sent.
            cityLookups: { left: CITY_LOOKUPS_PER_ANSWER },
            defer: c.get('defer'),
            ...(personal.activity ? { activity: personal.activity } : {}),
            activityOff: personal.activityOff,
            signedIn: !!user,
          },
          personal: personal.blocks,
        });
        deps.health.ok(AI_HEALTH_NAME[deps.config.ai.provider]);
        return c.json(res);
      } catch (err) {
        deps.health.fail(AI_HEALTH_NAME[deps.config.ai.provider], err);
        fallbackReason = err instanceof AiUnavailableError ? err.message : 'AI request failed.';
        if (err instanceof AiUnavailableError) logAiUnavailable(err.message);
        else console.error('[ai] agent error', err);
      }
    }
    const offline = await runOfflineAssistant(req, { ...toolContext(), defer: c.get('defer') });
    return c.json({
      ...offline,
      // Chat mode: the offline assistant answers too, but never operates the globe.
      actions: isAgentMode(req) ? offline.actions : [],
      notice: `${fallbackReason} ${offline.notice ?? ''}`.trim(),
    });
  });

  app.get('/api/ai/usage', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ budget: deps.budget.status(), recent: deps.budget.recent.slice(-20) });
  });

  /* ------------------------------------------------------------- payments */

  const payGuard = (c: Context<AppEnv>) => {
    const r = payLimiter.take(clientKey(c.req.raw.headers));
    if (!r.ok)
      throw new PaymentError(
        'RATE_LIMITED',
        'Too many payment requests. Please wait a minute.',
        409,
      );
    c.header('Cache-Control', 'no-store');
  };

  app.post('/api/payments/orders', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
    payGuard(c);
    const req = CreatePaymentRequestSchema.parse(await c.req.json());
    const { paymentId, orderId, record } = await deps.payments.create(req);
    return c.json({ paymentId, orderId, state: record.state, environment: record.environment });
  });

  app.post('/api/payments/orders/:orderId/capture', async (c) => {
    payGuard(c);
    const record = await deps.payments.capture(c.req.param('orderId'));
    return c.json({
      payment: record,
      verified: true,
      verifiedBy: 'PayPal Orders API capture response',
    });
  });

  app.post('/api/payments/orders/:orderId/cancel', async (c) => {
    payGuard(c);
    const record = await deps.payments.cancel(c.req.param('orderId'));
    return c.json({ payment: record });
  });

  app.get('/api/payments/:id', async (c) => {
    payGuard(c);
    const record = await deps.payments.refresh(c.req.param('id'));
    return c.json({ payment: record, verified: true, verifiedBy: 'PayPal Orders API (GET order)' });
  });

  app.post('/api/paypal/webhook', bodyLimit({ maxSize: 256 * 1024 }), async (c) => {
    const raw = await c.req.text();
    const result = await deps.payments.webhook(c.req.raw.headers, raw);
    return c.json(result);
  });

  /* ------------------------------------------------------------- ingestion */

  app.post('/api/ingest/run', async (c) => {
    const token = deps.config.ingestToken;
    const auth = c.req.header('Authorization');
    if (!token || auth !== `Bearer ${token}`) return c.json({ error: 'UNAUTHORIZED' }, 401);
    // ?wait=0: start and answer at once (a scheduler such as cron-job.org gives up after ~30 s;
    // on a small server a run can take longer). It carries on in the background.
    if (c.req.query('wait') === '0') {
      c.get('defer')(refreshLiveNews(deps, true));
      return c.json({ ok: true, started: true }, 202);
    }
    const run = await refreshLiveNews(deps, true);
    return c.json({
      ok: true,
      live: deps.repo.liveNewsStatus(),
      sources: run?.sources ?? [],
      gdelt: deps.health.get('gdelt'),
      rss: deps.health.get('rss'),
    });
  });

  app.notFound((c) => c.json({ error: 'NOT_FOUND', message: 'No such endpoint' }, 404));
  return app;
}

function count(values: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return out;
}
