/**
 * Worker bindings and parsed configuration. Secrets arrive as bindings (wrangler secrets /
 * .dev.vars / process.env for the Node dev server) and never leave the server.
 */
import { z } from 'zod';

export interface Env {
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_ENVIRONMENT?: string;
  PAYPAL_WEBHOOK_ID?: string;
  ANTHROPIC_API_KEY?: string;
  /** Google Gemini (free tier from aistudio.google.com). Chosen automatically when set. */
  GEMINI_API_KEY?: string;
  /** OpenAI-compatible gateways (e.g. OpenCode Go). Ignored when AI_PROVIDER=anthropic. */
  OPENCODE_API_KEY?: string;
  OPENAI_API_KEY?: string;
  /**
   * `gemini`, `openai` (any OpenAI-compatible Chat Completions endpoint: Groq, Cerebras,
   * OpenRouter, OpenCode…) or `anthropic`. Default: the first of these whose key is set.
   */
  AI_PROVIDER?: string;
  /** Base URL including the version segment, e.g. https://opencode.ai/inference/go/openai/v1 */
  AI_BASE_URL?: string;
  /** Sent as x-opencode-session (OpenCode Go routing). Defaults to a per-process id. */
  AI_SESSION_ID?: string;
  AI_MODEL_STRONG?: string;
  AI_MODEL_FAST?: string;
  AI_DAILY_BUDGET_USD?: string;
  AI_REQUESTS_PER_MINUTE?: string;
  /** Neon connection string (secret). The Node dev server also accepts other PostgreSQL URLs. */
  DATABASE_URL?: string;
  GDELT_ENABLED?: string;
  GDELT_QUERIES?: string;
  /**
   * "files" (default): the 15-minute GKG files on data.gdeltproject.org, no rate limit.
   * "api": the DOC 2.0 search API (rate-limited per IP; often HTTP 429 from shared addresses).
   */
  GDELT_SOURCE?: string;
  /** News of the past (2000 → live) from Wikipedia on the timeline. Default on; "false" turns it off. */
  PAST_NEWS_ENABLED?: string;
  /** Named-publisher RSS ingestion. Default off; set "true" to enable. */
  RSS_ENABLED?: string;
  HISTORICAL_BASEMAPS_BASE_URL?: string;
  /** Where outlets are based (GDELT's list, split into files); default: the web app's copy. */
  PUBLISHER_DIRECTORY_URL?: string;
  /** The globe's place names (cities, rivers…); default: the web app's copy. */
  PLACE_NAMES_URL?: string;
  WIKIPEDIA_USER_AGENT?: string;
  /**
   * A marked city's boundary, and cities the globe's own names do not have, from OpenStreetMap
   * (Nominatim). OFF unless "true": the public server's usage policy
   * (https://operations.osmfoundation.org/policies/nominatim/) allows its use only by the
   * deliberate decision of whoever runs the app. Off, every marked city is a pin.
   */
  CITY_BOUNDARIES_ENABLED?: string;
  /** Another Nominatim than the public one (self-hosted, or a provider's), without "/search". */
  NOMINATIM_BASE_URL?: string;
  /**
   * Who is asking, as the policy requires: the app's name and how to reach who runs it.
   * Default: WIKIPEDIA_USER_AGENT.
   */
  NOMINATIM_USER_AGENT?: string;
  ALLOWED_ORIGINS?: string;
  PUBLIC_APP_URL?: string;
  INGEST_TOKEN?: string;
  /** Signs account sessions; 32+ random characters (openssl rand -base64 32). Required in production. */
  BETTER_AUTH_SECRET?: string;
  /** Google sign-in (an OAuth client from Google Cloud); off unless both are set. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Account emails: "brevo" sends through Brevo; anything else prints them to the console. */
  MAIL_PROVIDER?: string;
  BREVO_API_KEY?: string;
  /** Sender address (verified in Brevo) and name for account emails. */
  MAIL_FROM?: string;
  MAIL_FROM_NAME?: string;
  /** Free deployment: the secret the site's Cloudflare Worker sends with every API request. */
  PROXY_SECRET?: string;
  /**
   * The website's files (apps/web/dist), when this Worker serves them too (wrangler.toml
   * [assets]): the API reads its data files (place names, publisher directory) through it.
   */
  ASSETS?: { fetch(request: Request): Promise<Response> };
  GEO_CACHE?: R2Bucket;
}

/** Pinned commit of aourednik/historical-basemaps (GPL-3.0) — fetched at runtime, never vendored. */
export const HISTORICAL_BASEMAPS_COMMIT = 'da7a4b735ecef70aebdc9c73e409d8a2500d50f3';

const ConfigSchema = z.object({
  paypal: z.object({
    clientId: z.string().nullable(),
    clientSecret: z.string().nullable(),
    environment: z.enum(['sandbox', 'live']),
    webhookId: z.string().nullable(),
  }),
  ai: z.object({
    provider: z.enum(['gemini', 'anthropic', 'openai']),
    apiKey: z.string().nullable(),
    baseUrl: z.string().nullable(),
    sessionId: z.string().nullable(),
    strongModel: z.string(),
    fastModel: z.string(),
    dailyBudgetUsd: z.number().nonnegative(),
    requestsPerMinute: z.number().int().positive(),
  }),
  database: z.object({ url: z.string().nullable() }),
  pastNews: z.object({ enabled: z.boolean() }),
  auth: z.object({
    /** null: a fixed development secret (sessions are not safe; never in production). */
    secret: z.string().min(32).nullable(),
    google: z.object({ clientId: z.string(), clientSecret: z.string() }).nullable(),
    mail: z.object({
      provider: z.enum(['log', 'brevo']),
      brevoApiKey: z.string().nullable(),
      from: z.string().nullable(),
      fromName: z.string(),
    }),
  }),
  gdelt: z.object({
    enabled: z.boolean(),
    queries: z.array(z.string()),
    source: z.enum(['files', 'api']),
  }),
  rss: z.object({ enabled: z.boolean() }),
  basemapsBaseUrl: z.string(),
  publisherDirectoryUrl: z.string(),
  placeNamesUrl: z.string(),
  wikipediaUserAgent: z.string(),
  cities: z.object({ enabled: z.boolean(), baseUrl: z.string(), userAgent: z.string() }),
  allowedOrigins: z.array(z.string()),
  publicAppUrl: z.string(),
  ingestToken: z.string().nullable(),
});
export type Config = z.infer<typeof ConfigSchema>;

const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

/** OpenStreetMap's own Nominatim: a donated server with a strict usage policy. */
export const NOMINATIM_PUBLIC_URL = 'https://nominatim.openstreetmap.org';

/** An http(s) address, or null for anything else. */
function httpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? value : null;
  } catch {
    return null;
  }
}

export const DEFAULT_GDELT_QUERIES = [
  '(earthquake OR flood OR wildfire OR cyclone OR typhoon OR hurricane OR tsunami) sourcelang:english',
  '(military OR missile OR airstrike OR troops OR ceasefire OR "coast guard") sourcelang:english',
  '(summit OR election OR protest OR sanctions OR treaty) sourcelang:english',
];

/** Google's OpenAI-compatible endpoint for Gemini (Chat Completions with tools). */
export const GEMINI_OPENAI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';

/**
 * Default models per provider. Gemini: free-tier models chosen for agent use (tool calling)
 * and speed — measured 2026-11-09, see PROVIDERS.md.
 */
export const DEFAULT_MODELS = {
  gemini: { strong: 'gemini-flash-lite-latest', fast: 'gemini-flash-lite-latest' },
  openai: { strong: 'deepseek-v4.1-flash', fast: 'deepseek-v4.1-flash' },
  anthropic: { strong: 'claude-opus-5-5', fast: 'claude-haiku-5-5' },
} as const;

/**
 * Tried in order when a Gemini model is busy (503 "high demand"), rate-limited (429), gone
 * (404) or too slow — free-tier capacity and speed change by the minute, and each model has
 * its own quota. Measured 2026-11-09 with the agent's real tools ("Show me Berlin and
 * highlight Germany"):
 *  - gemini-flash-lite-latest (the default; Google's current Flash-Lite): ~1.4–1.7 s, right
 *    parallel tool calls; the alias also survives retirements like 2.5's.
 *  - 3.1 Flash-Lite ~1.4 s (7 s at busy moments), right calls; 3.5 Flash-Lite ~1.3 s but
 *    missed the highlight.
 *  - 3.6 Flash ~4 s and 3.5 Flash ~5 s: smarter, but 20 requests a day each on the free tier
 *    (an agent question takes 3–6), so they come last.
 *  - 3.7/3.8 Flash and gemini-flash-latest were busy or timing out; 2.5 models are closed to
 *    new users.
 */
export const GEMINI_FALLBACKS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
];

export function loadConfig(env: Env): Config {
  const environment = (blank(env.PAYPAL_ENVIRONMENT) ?? 'sandbox').toLowerCase();
  // Provider selection: explicit AI_PROVIDER wins; otherwise an OpenAI-compatible key (OpenCode /
  // OpenAI) selects that path, and a bare ANTHROPIC_API_KEY keeps the original Anthropic path.
  const explicitProvider = blank(env.AI_PROVIDER)?.toLowerCase();
  const geminiKey = blank(env.GEMINI_API_KEY);
  const openAiKey = blank(env.OPENCODE_API_KEY) ?? blank(env.OPENAI_API_KEY);
  const anthropicKey = blank(env.ANTHROPIC_API_KEY);
  const provider: 'gemini' | 'openai' | 'anthropic' =
    explicitProvider === 'gemini' ||
    explicitProvider === 'openai' ||
    explicitProvider === 'anthropic'
      ? explicitProvider
      : geminiKey
        ? 'gemini'
        : openAiKey
          ? 'openai'
          : 'anthropic';
  const aiApiKey =
    provider === 'gemini'
      ? geminiKey
      : provider === 'openai'
        ? (openAiKey ?? anthropicKey)
        : anthropicKey;
  const aiBaseUrl =
    blank(env.AI_BASE_URL) ??
    (provider === 'gemini'
      ? GEMINI_OPENAI_BASE_URL
      : provider === 'openai'
        ? 'https://opencode.ai/inference/go/openai/v1'
        : null);
  // A model named for another provider (e.g. claude-… left over with a Gemini key) is ignored.
  const model = (value: string | undefined, fallback: string) => {
    const v = blank(value);
    const foreign =
      v &&
      ((provider !== 'anthropic' && v.startsWith('claude-')) ||
        (provider !== 'gemini' && v.startsWith('gemini-')));
    return v && !foreign ? v : fallback;
  };
  const defaults = DEFAULT_MODELS[provider];
  const userAgent =
    blank(env.WIKIPEDIA_USER_AGENT) ??
    'WorldLens/0.1 (https://github.com/HarveyAll123/worldlens-ai; hackathon project)';
  const nominatim = httpUrl(blank(env.NOMINATIM_BASE_URL) ?? NOMINATIM_PUBLIC_URL);
  return ConfigSchema.parse({
    paypal: {
      clientId: blank(env.PAYPAL_CLIENT_ID),
      clientSecret: blank(env.PAYPAL_CLIENT_SECRET),
      environment: environment === 'live' ? 'live' : 'sandbox',
      webhookId: blank(env.PAYPAL_WEBHOOK_ID),
    },
    ai: {
      provider,
      apiKey: aiApiKey,
      baseUrl: aiBaseUrl,
      sessionId: blank(env.AI_SESSION_ID),
      strongModel: model(env.AI_MODEL_STRONG, defaults.strong),
      fastModel: model(env.AI_MODEL_FAST, defaults.fast),
      dailyBudgetUsd: Number(blank(env.AI_DAILY_BUDGET_USD) ?? '5'),
      requestsPerMinute: Math.max(1, Math.floor(Number(blank(env.AI_REQUESTS_PER_MINUTE) ?? '8'))),
    },
    database: { url: blank(env.DATABASE_URL) },
    pastNews: { enabled: (blank(env.PAST_NEWS_ENABLED) ?? 'true').toLowerCase() !== 'false' },
    auth: {
      secret: blank(env.BETTER_AUTH_SECRET),
      google:
        blank(env.GOOGLE_CLIENT_ID) && blank(env.GOOGLE_CLIENT_SECRET)
          ? {
              clientId: env.GOOGLE_CLIENT_ID!.trim(),
              clientSecret: env.GOOGLE_CLIENT_SECRET!.trim(),
            }
          : null,
      mail: {
        provider:
          blank(env.MAIL_PROVIDER)?.toLowerCase() === 'brevo' &&
          blank(env.BREVO_API_KEY) &&
          blank(env.MAIL_FROM)
            ? 'brevo'
            : 'log',
        brevoApiKey: blank(env.BREVO_API_KEY),
        from: blank(env.MAIL_FROM),
        fromName: blank(env.MAIL_FROM_NAME) ?? 'WorldLens',
      },
    },
    rss: { enabled: (blank(env.RSS_ENABLED) ?? 'false').toLowerCase() === 'true' },
    gdelt: {
      enabled: (blank(env.GDELT_ENABLED) ?? 'true') !== 'false',
      queries:
        blank(env.GDELT_QUERIES)
          ?.split('||')
          .map((q) => q.trim())
          .filter(Boolean) ?? DEFAULT_GDELT_QUERIES,
      source: blank(env.GDELT_SOURCE)?.toLowerCase() === 'api' ? 'api' : 'files',
    },
    basemapsBaseUrl:
      blank(env.HISTORICAL_BASEMAPS_BASE_URL) ??
      `https://cdn.jsdelivr.net/gh/aourednik/historical-basemaps@${HISTORICAL_BASEMAPS_COMMIT}/geojson/`,
    wikipediaUserAgent: userAgent,
    cities: {
      // Opt-in, and only with an address to ask: a base URL that is none switches it off.
      enabled: blank(env.CITY_BOUNDARIES_ENABLED)?.toLowerCase() === 'true' && !!nominatim,
      baseUrl: nominatim ?? NOMINATIM_PUBLIC_URL,
      userAgent: blank(env.NOMINATIM_USER_AGENT) ?? userAgent,
    },
    allowedOrigins: (blank(env.ALLOWED_ORIGINS) ?? 'http://localhost:5173,http://127.0.0.1:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    publicAppUrl: blank(env.PUBLIC_APP_URL) ?? 'http://localhost:5173',
    publisherDirectoryUrl:
      blank(env.PUBLISHER_DIRECTORY_URL) ??
      `${(blank(env.PUBLIC_APP_URL) ?? 'http://localhost:5173').replace(/\/$/, '')}/data/publishers/`,
    placeNamesUrl:
      blank(env.PLACE_NAMES_URL) ??
      `${(blank(env.PUBLIC_APP_URL) ?? 'http://localhost:5173').replace(/\/$/, '')}/data/places/names.json`,
    ingestToken: blank(env.INGEST_TOKEN),
  });
}
