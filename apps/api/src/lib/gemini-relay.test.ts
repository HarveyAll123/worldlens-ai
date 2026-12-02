import { describe, expect, it, vi } from 'vitest';
import {
  GEMINI_ORIGIN,
  GEMINI_RELAY_PATH,
  RELAY_COLO_HEADER,
  relayGemini,
  viaOwnRelay,
} from './gemini-relay';
import { PROXY_SECRET_HEADER } from './proxy';

const SITE = 'https://worldlens.example.workers.dev';
const SECRET = 'shared-secret-for-tests';
const chat = `${SITE}${GEMINI_RELAY_PATH}v1beta/openai/chat/completions`;

function call(url: string, init: RequestInit & { secret?: string | null } = {}) {
  const headers = new Headers(init.headers);
  if (init.secret !== null) headers.set(PROXY_SECRET_HEADER, init.secret ?? SECRET);
  return new Request(url, { method: init.method ?? 'POST', headers, body: init.body ?? null });
}

describe('the Gemini relay in the site’s Worker', () => {
  it('passes an authorised chat request on to Google — key, body and answer — and nothing else', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`${GEMINI_ORIGIN}/v1beta/openai/chat/completions`);
      const headers = new Headers(init?.headers);
      expect(headers.get('authorization')).toBe('Bearer gemini-key');
      expect(headers.get('content-type')).toBe('application/json');
      // The shared secret and the visitor-facing headers stay behind.
      expect(headers.get(PROXY_SECRET_HEADER)).toBeNull();
      expect(headers.get('cookie')).toBeNull();
      expect(new TextDecoder().decode(init?.body as ArrayBuffer)).toBe('{"model":"m"}');
      return new Response('{"choices":[]}', {
        status: 200,
        headers: { 'content-type': 'application/json', 'set-cookie': 'x=1' },
      });
    }) as unknown as typeof fetch;
    const res = await relayGemini(
      call(chat, {
        body: '{"model":"m"}',
        headers: {
          authorization: 'Bearer gemini-key',
          'content-type': 'application/json',
          cookie: 'session=abc',
        },
      }),
      SECRET,
      fetchImpl,
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"choices":[]}');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('keeps Google’s refusals as they are (status and reason)', async () => {
    const fetchImpl = vi.fn(
      async () => new Response('{"error":{"message":"nope"}}', { status: 400 }),
    ) as unknown as typeof fetch;
    const res = await relayGemini(call(chat, { body: '{}' }), SECRET, fetchImpl);
    expect(res.status).toBe(400);
    expect(await res.text()).toContain('nope');
  });

  it('passes nothing on without the right secret, and only the two calls the assistant makes', async () => {
    const mock = vi.fn(async () => new Response('{}'));
    const fetchImpl = mock as unknown as typeof fetch;
    // No secret header at all: not the backend — a plain 404.
    expect(
      (await relayGemini(call(chat, { secret: null, body: '{}' }), SECRET, fetchImpl)).status,
    ).toBe(404);
    // The backend's calls that are refused say why (403: not tried on another model).
    // `workerSecret: null` = the Worker has none (undefined would mean "the usual one").
    const refusedFor = async (req: Request, workerSecret: string | null = SECRET) => {
      const res = await relayGemini(req, workerSecret ?? undefined, fetchImpl, 'SIN');
      expect(res.status).toBe(403);
      expect(res.headers.get(RELAY_COLO_HEADER)).toBe('SIN');
      return String(((await res.json()) as { message: string }).message);
    };
    expect(await refusedFor(call(chat, { secret: 'wrong-secret-for-tests', body: '{}' }))).toMatch(
      /does not match/,
    );
    expect(await refusedFor(call(chat, { secret: '', body: '{}' }))).toMatch(/does not match/);
    for (const url of [
      `${SITE}${GEMINI_RELAY_PATH}v1beta/models/gemini-x:generateContent`,
      `${SITE}${GEMINI_RELAY_PATH}v1beta/files`,
      `${SITE}${GEMINI_RELAY_PATH}v1beta/openai/chat/completions/../../../tunedModels`,
    ])
      expect(await refusedFor(call(url, { body: '{}' }))).toMatch(/only chat completions/);
    expect(await refusedFor(call(chat, { method: 'DELETE' }))).toMatch(/only chat completions/);
    // No secret configured on the Worker: nothing goes through at all.
    expect(await refusedFor(call(chat, { body: '{}' }), null)).toMatch(/no PROXY_SECRET/);
    expect(await refusedFor(call(chat, { body: '{}' }), '   ')).toMatch(/no PROXY_SECRET/);
    expect(mock).not.toHaveBeenCalled();
    // Spaces around the Worker's secret (as pasted) do not matter, as on the backend.
    const padded = await relayGemini(call(chat, { body: '{}' }), ` ${SECRET}\n`, fetchImpl);
    expect(padded.status).toBe(200);
    mock.mockClear();
    // The model list (to check a key) is allowed, with GET.
    const list = await relayGemini(
      call(`${SITE}${GEMINI_RELAY_PATH}v1beta/models?pageSize=1`, { method: 'GET' }),
      SECRET,
      fetchImpl,
    );
    expect(list.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledWith(
      `${GEMINI_ORIGIN}/v1beta/models?pageSize=1`,
      expect.objectContaining({ method: 'GET', body: null }),
    );
  });

  it('the backend sends the secret only to the relay on the site’s own address', () => {
    expect(viaOwnRelay(`${SITE}${GEMINI_RELAY_PATH}v1beta/openai`, SITE)).toBe(true);
    expect(viaOwnRelay(`${SITE}${GEMINI_RELAY_PATH}v1beta/openai`, `${SITE}/`)).toBe(true);
    // Google itself, another host with the same path, or no base URL: no secret.
    expect(viaOwnRelay(`${GEMINI_ORIGIN}/v1beta/openai`, SITE)).toBe(false);
    expect(viaOwnRelay(`https://evil.example${GEMINI_RELAY_PATH}v1beta/openai`, SITE)).toBe(false);
    expect(viaOwnRelay(`${SITE}/api/other`, SITE)).toBe(false);
    expect(viaOwnRelay(null, SITE)).toBe(false);
    expect(viaOwnRelay('not a url', SITE)).toBe(false);
  });

  it('wired into the backend: Gemini calls go to the relay with the secret only when AI_BASE_URL is it', async () => {
    const { createDeps } = await import('../deps');
    const seen: Array<{ url: string; secret: string | null }> = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('chat/completions'))
        seen.push({ url, secret: new Headers(init?.headers).get(PROXY_SECRET_HEADER) });
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }),
        { headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;
    const ask = (env: Record<string, string>) =>
      createDeps(
        { GDELT_ENABLED: 'false', GEMINI_API_KEY: 'g-key', ...env },
        { fetchImpl },
      ).ai.turn({
        tier: 'fast',
        purpose: 'agent',
        system: 's',
        messages: [{ role: 'user', content: 'hi' }],
        maxTokens: 10,
      });
    await ask({
      PUBLIC_APP_URL: SITE,
      PROXY_SECRET: SECRET,
      AI_BASE_URL: `${SITE}${GEMINI_RELAY_PATH}v1beta/openai`,
    });
    await ask({ PUBLIC_APP_URL: SITE, PROXY_SECRET: SECRET });
    expect(seen).toEqual([
      { url: `${SITE}${GEMINI_RELAY_PATH}v1beta/openai/chat/completions`, secret: SECRET },
      { url: `${GEMINI_ORIGIN}/v1beta/openai/chat/completions`, secret: null },
    ]);
  });

  it('tries a location refusal again (another address may pass) and says where it ran', async () => {
    const refused = () =>
      new Response(
        JSON.stringify([
          { error: { code: 400, message: 'User location is not supported for the API use.' } },
        ]),
        { status: 400, headers: { 'content-type': 'application/json' } },
      );
    const ok = () =>
      new Response('{"choices":[]}', { headers: { 'content-type': 'application/json' } });
    // Refused once, then accepted: the backend sees only the answer.
    const once = vi.fn<typeof fetch>().mockResolvedValueOnce(refused()).mockResolvedValueOnce(ok());
    const res = await relayGemini(call(chat, { body: '{"model":"m"}' }), SECRET, once, 'SIN');
    expect(res.status).toBe(200);
    expect(res.headers.get(RELAY_COLO_HEADER)).toBe('SIN');
    expect(once).toHaveBeenCalledTimes(2);
    // The same body is sent each time.
    for (const [, init] of once.mock.calls)
      expect(new TextDecoder().decode(init?.body as ArrayBuffer)).toBe('{"model":"m"}');
    // Refused every time: three tries, then Google's answer as it is.
    const always = vi.fn<typeof fetch>(async () => refused());
    const res2 = await relayGemini(call(chat, { body: '{}' }), SECRET, always, 'HKG');
    expect(always).toHaveBeenCalledTimes(3);
    expect(res2.status).toBe(400);
    expect(res2.headers.get(RELAY_COLO_HEADER)).toBe('HKG');
    expect(await res2.text()).toContain('User location is not supported');
    // Any other 400 (a bad request) is not tried again.
    const bad = vi.fn<typeof fetch>(
      async () => new Response('{"error":{"message":"bad"}}', { status: 400 }),
    );
    const res3 = await relayGemini(call(chat, { body: '{}' }), SECRET, bad);
    expect(bad).toHaveBeenCalledTimes(1);
    expect(await res3.text()).toContain('bad');
  });

  it('the backend names the relay’s data centre in its error, so the logs say where Google refused', async () => {
    const { OpenAiCompatibleProvider } = await import('../ai/openai');
    const provider = new OpenAiCompatibleProvider({
      apiKey: 'g-key',
      baseUrl: `${SITE}${GEMINI_RELAY_PATH}v1beta/openai`,
      models: { fast: 'm', strong: 'm' },
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({ error: { message: 'User location is not supported for the API use.' } }),
          { status: 400, headers: { [RELAY_COLO_HEADER]: 'HKG' } },
        )) as unknown as typeof fetch,
    });
    await expect(
      provider.turn({
        tier: 'fast',
        purpose: 'agent',
        system: 's',
        messages: [{ role: 'user', content: 'hi' }],
        maxTokens: 5,
      }),
    ).rejects.toThrow(
      'AI provider error (400): User location is not supported for the API use. [relayed via Cloudflare HKG]',
    );
  });

  it('a relay that refuses, or is missing, is reported as such — not as an unavailable model', async () => {
    const { OpenAiCompatibleProvider } = await import('../ai/openai');
    const ask = (res: () => Response) => {
      const fetchImpl = vi.fn(async () => res()) as unknown as typeof fetch;
      const p = new OpenAiCompatibleProvider({
        apiKey: 'g-key',
        baseUrl: `${SITE}${GEMINI_RELAY_PATH}v1beta/openai`,
        models: { fast: 'm', strong: 'm' },
        fallbacks: ['other-model'],
        fetchImpl,
      });
      const turn = p.turn({
        tier: 'fast',
        purpose: 'agent',
        system: 's',
        messages: [{ role: 'user', content: 'hi' }],
        maxTokens: 5,
      });
      return { turn, fetchImpl };
    };
    // The relay's own refusal (wrong secret).
    const wrong = ask(() =>
      Response.json(
        {
          error: 'RELAY_REFUSED',
          message:
            "The site's Gemini relay refused the call: the shared secret does not match the Worker's PROXY_SECRET.",
        },
        { status: 403 },
      ),
    );
    await expect(wrong.turn).rejects.toThrow(
      /authentication failed \(403\): The site's Gemini relay refused the call/,
    );
    expect(wrong.fetchImpl).toHaveBeenCalledTimes(1);
    // The Worker without the relay passes the call to the API, which has no such endpoint.
    const missing = ask(() =>
      Response.json({ error: 'NOT_FOUND', message: 'No such endpoint' }, { status: 404 }),
    );
    await expect(missing.turn).rejects.toThrow(/AI relay not found: .*pnpm deploy:free/);
    expect(missing.fetchImpl).toHaveBeenCalledTimes(1);
    // Google's own 404 for a retired model still moves on to the next model.
    const retired = ask(
      () => new Response('{"error":{"message":"model not found"}}', { status: 404 }),
    );
    await expect(retired.turn).rejects.toThrow(/busy or model unavailable \(404\)/);
    expect(retired.fetchImpl).toHaveBeenCalledTimes(2);
  });
});
