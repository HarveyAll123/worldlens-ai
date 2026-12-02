import { describe, expect, it } from 'vitest';
import { DEFAULT_MODELS, GEMINI_OPENAI_BASE_URL, NOMINATIM_PUBLIC_URL, loadConfig } from './env';

describe('city lookups (OpenStreetMap)', () => {
  it('are off until whoever runs the app decides to turn them on', () => {
    // The public server's usage policy asks for that decision: no default makes it for them.
    expect(loadConfig({}).cities).toMatchObject({ enabled: false, baseUrl: NOMINATIM_PUBLIC_URL });
    for (const value of ['false', '1', 'yes', 'on', ' '])
      expect(loadConfig({ CITY_BOUNDARIES_ENABLED: value }).cities.enabled).toBe(false);
    expect(loadConfig({ CITY_BOUNDARIES_ENABLED: ' TRUE ' }).cities.enabled).toBe(true);
  });

  it('ask the server named, as the app named — an address that is none switches them off', () => {
    const own = loadConfig({
      CITY_BOUNDARIES_ENABLED: 'true',
      NOMINATIM_BASE_URL: 'https://nominatim.example.org/',
      NOMINATIM_USER_AGENT: 'Example/1.0 (ops@example.org)',
    }).cities;
    expect(own).toEqual({
      enabled: true,
      baseUrl: 'https://nominatim.example.org/',
      userAgent: 'Example/1.0 (ops@example.org)',
    });
    // Without a name of their own they say who the app says it is to Wikipedia.
    expect(
      loadConfig({ CITY_BOUNDARIES_ENABLED: 'true', WIKIPEDIA_USER_AGENT: 'Mine/2.0' }).cities
        .userAgent,
    ).toBe('Mine/2.0');
    for (const bad of ['nominatim.example.org', 'ftp://x.example.org', 'javascript:alert(1)'])
      expect(
        loadConfig({ CITY_BOUNDARIES_ENABLED: 'true', NOMINATIM_BASE_URL: bad }).cities,
      ).toMatchObject({ enabled: false, baseUrl: NOMINATIM_PUBLIC_URL });
  });
});

describe('AI provider configuration', () => {
  it('uses Gemini when its key is set, with free fast models by default', () => {
    const ai = loadConfig({ GEMINI_API_KEY: 'g-key' }).ai;
    expect(ai).toMatchObject({
      provider: 'gemini',
      apiKey: 'g-key',
      baseUrl: GEMINI_OPENAI_BASE_URL,
      strongModel: DEFAULT_MODELS.gemini.strong,
      fastModel: DEFAULT_MODELS.gemini.fast,
    });
  });

  it('ignores model names left over from another provider', () => {
    const ai = loadConfig({
      GEMINI_API_KEY: 'g-key',
      AI_MODEL_STRONG: 'claude-opus-5-5',
      AI_MODEL_FAST: 'gemini-3.6-flash',
    }).ai;
    expect(ai.strongModel).toBe(DEFAULT_MODELS.gemini.strong);
    expect(ai.fastModel).toBe('gemini-3.6-flash');
  });

  it('keeps an explicit provider choice and the old defaults', () => {
    expect(
      loadConfig({ GEMINI_API_KEY: 'g', ANTHROPIC_API_KEY: 'a', AI_PROVIDER: 'anthropic' }).ai,
    ).toMatchObject({ provider: 'anthropic', apiKey: 'a', strongModel: 'claude-opus-5-5' });
    expect(loadConfig({ ANTHROPIC_API_KEY: 'a' }).ai.provider).toBe('anthropic');
    expect(loadConfig({}).ai.apiKey).toBeNull();
  });
});
