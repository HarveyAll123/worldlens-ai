import { describe, expect, it, vi } from 'vitest';
import { GEMINI_ORIGIN, GEMINI_RELAY_PATH, relayGemini, viaOwnRelay } from './gemini-relay';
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

  it('is invisible without the secret, and open only for the two calls the assistant makes', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}')) as unknown as typeof fetch;
    const refused = [
      call(chat, { secret: null, body: '{}' }),
      call(chat, { secret: 'wrong-secret-for-tests', body: '{}' }),
      call(chat, { secret: '', body: '{}' }),
      call(`${SITE}${GEMINI_RELAY_PATH}v1beta/models/gemini-x:generateContent`, { body: '{}' }),
      call(`${SITE}${GEMINI_RELAY_PATH}v1beta/files`, { body: '{}' }),
      call(`${SITE}${GEMINI_RELAY_PATH}v1beta/openai/chat/completions/../../../tunedModels`, {
        body: '{}',
      }),
      call(chat, { method: 'DELETE' }),
    ];
    for (const req of refused) expect((await relayGemini(req, SECRET, fetchImpl)).status).toBe(404);
    // No secret configured on the Worker: nothing goes through at all.
    expect((await relayGemini(call(chat, { body: '{}' }), undefined, fetchImpl)).status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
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
});
