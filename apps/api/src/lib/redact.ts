/**
 * Removes credentials from text before it is stored in provider health (public via
 * GET /api/health) or written to logs. Driver errors can embed a whole connection string,
 * e.g. the Neon driver's "not a valid URL (connection string: …)".
 */
const DB_URL = /\b(?:postgres|postgresql):\/\/\S+/gi;
const URL_CREDENTIALS = /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@'"]*@/gi;
/** Google API keys (Gemini), Anthropic/OpenAI-style keys and bearer tokens. */
const API_KEYS = /\bAIza[0-9A-Za-z_-]{20,}|\bsk-[A-Za-z0-9_-]{16,}/g;
const BEARER = /\b(Bearer\s+)[^\s"',]+/gi;

export function redactSecrets(text: string): string {
  return text
    .replace(DB_URL, '[connection string]')
    .replace(URL_CREDENTIALS, '$1[redacted]@')
    .replace(API_KEYS, '[redacted]')
    .replace(BEARER, '$1[redacted]');
}
