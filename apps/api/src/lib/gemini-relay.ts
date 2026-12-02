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
/** Which Cloudflare data centre ran the relay (Google judges the call by where it leaves from). */
export const RELAY_COLO_HEADER = 'x-worldlens-relay-colo';
/** Google's refusal of a caller's location — worth another try, on another of Cloudflare's addresses. */
const LOCATION_REFUSED = /location is not supported/i;
const LOCATION_RETRIES = 2;

/** The Worker's side: pass an authorised Gemini call on to Google and its answer back. */
export async function relayGemini(
  request: Request,
  secret: string | undefined,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  /** The data centre running the Worker (request.cf.colo), reported back to the backend. */
  colo?: string,
): Promise<Response> {
  const url = new URL(request.url);
  const rest = url.pathname.startsWith(GEMINI_RELAY_PATH)
    ? url.pathname.slice(GEMINI_RELAY_PATH.length)
    : '';
  // A call without the shared secret header is not the backend's: nothing to see here.
  const given = request.headers.get(PROXY_SECRET_HEADER);
  if (given === null)
    return Response.json({ error: 'NOT_FOUND', message: 'Not found.' }, { status: 404 });
  // The backend's call, refused: say why (it lands in the backend's log and /api/health), so a
  // relay problem no longer reads as "model unavailable". 403 is not tried on another model.
  const refused = (why: string) =>
    Response.json(
      { error: 'RELAY_REFUSED', message: `The site's Gemini relay refused the call: ${why}` },
      { status: 403, headers: colo ? { [RELAY_COLO_HEADER]: colo.slice(0, 8) } : {} },
    );
  const expected = secret?.trim();
  if (!expected) return refused('the Worker has no PROXY_SECRET.');
  if (!sameSecret(given.trim(), expected))
    return refused("the shared secret does not match the Worker's PROXY_SECRET.");
  if (!ALLOWED.test(rest) || (request.method !== 'POST' && request.method !== 'GET'))
    return refused('it passes on only chat completions and the model list.');
  const headers = new Headers();
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // A chat request is a few hundred KB at most: read whole, so it can be sent again.
  const body = request.method === 'POST' ? await request.arrayBuffer() : null;
  const send = () =>
    fetchImpl(`${GEMINI_ORIGIN}/${rest}${url.search}`, { method: request.method, headers, body });
  let res = await send();
  // Cloudflare's addresses in one city are not all judged alike: a refusal of the caller's
  // location is tried again a couple of times before it is passed back.
  for (let retry = 0; retry < LOCATION_RETRIES && res.status === 400; retry++) {
    const text = await res.text();
    if (!LOCATION_REFUSED.test(text)) {
      res = new Response(text, res);
      break;
    }
    res = await send();
  }
  const out = new Headers({ 'cache-control': 'no-store' });
  const type = res.headers.get('content-type');
  if (type) out.set('content-type', type);
  if (colo) out.set(RELAY_COLO_HEADER, colo.slice(0, 8));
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
