/**
 * Gemini through the site's own Cloudflare Worker (deploy/free/worker.ts).
 *
 * Google refuses Gemini calls from places it does not serve — HTTP 400 "User location is not
 * supported for the API use" — and judges the place by the caller's address. On 2026-12-02 it
 * refused the backend on Render (Singapore region) while the same key worked elsewhere. The
 * Worker runs on Cloudflare's network, so the backend can send its Gemini calls there instead:
 * set AI_BASE_URL to the site's address + GEMINI_RELAY_PATH + "v1beta/openai". The Worker passes
 * a call on only when it carries the shared secret (PROXY_SECRET, which the Worker already
 * sends the backend), so the relay is no open door to Google for anyone else; and only the two
 * calls the assistant needs (chat completions, the model list) go through.
 */
import { PROXY_SECRET_HEADER, sameSecret } from './proxy';

/** Under /api/* so the Worker runs for it (wrangler.toml run_worker_first) and never Render. */
export const GEMINI_RELAY_PATH = '/api/ai-relay/gemini/';
export const GEMINI_ORIGIN = 'https://generativelanguage.googleapis.com';

const ALLOWED = /^v1beta\/(?:openai\/chat\/completions|models)(?:\/[\w.-]+)?$/;
const FORWARDED = ['authorization', 'x-goog-api-key', 'content-type', 'accept'];

/** The Worker's side: pass an authorised Gemini call on to Google and its answer back. */
export async function relayGemini(
  request: Request,
  secret: string | undefined,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): Promise<Response> {
  const url = new URL(request.url);
  const rest = url.pathname.startsWith(GEMINI_RELAY_PATH)
    ? url.pathname.slice(GEMINI_RELAY_PATH.length)
    : '';
  // Anything else looks like a page that is not there: the relay does not show itself.
  const notFound = () =>
    Response.json({ error: 'NOT_FOUND', message: 'Not found.' }, { status: 404 });
  if (!secret || !sameSecret(request.headers.get(PROXY_SECRET_HEADER) ?? '', secret))
    return notFound();
  if (!ALLOWED.test(rest) || (request.method !== 'POST' && request.method !== 'GET'))
    return notFound();
  const headers = new Headers();
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const res = await fetchImpl(`${GEMINI_ORIGIN}/${rest}${url.search}`, {
    method: request.method,
    headers,
    // A chat request is a few hundred KB at most: read whole, nothing to stream.
    body: request.method === 'POST' ? await request.arrayBuffer() : null,
  });
  const out = new Headers({ 'cache-control': 'no-store' });
  const type = res.headers.get('content-type');
  if (type) out.set('content-type', type);
  return new Response(res.body, { status: res.status, headers: out });
}

/**
 * The backend's side: whether its AI base URL is this relay on the site's own address — then
 * it sends the shared secret with its Gemini calls. Never to any other host.
 */
export function viaOwnRelay(baseUrl: string | null | undefined, publicAppUrl: string): boolean {
  if (!baseUrl) return false;
  try {
    const base = new URL(baseUrl);
    return (
      base.origin === new URL(publicAppUrl).origin && base.pathname.startsWith(GEMINI_RELAY_PATH)
    );
  } catch {
    return false;
  }
}
