/**
 * Online API client. Same Hono OpenAPI contract as web.
 * Web generates its client with Orval into apps/web/src/api (not
 * committed — see the survey in docs/modules/mobile/SPEC.md).
 * Mobile uses the same OpenAPI document: run
 * `pnpm --filter @avuny/books-mobile openapi:generate`
 * (scripts/generate-openapi-client.ts) to regenerate this client.
 * Offline reads do NOT go through here — they read SQLite.
 */
const baseUrl = process.env.EXPO_PUBLIC_API_URL;

if (!baseUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not set. See .env.example.');
}

export const apiClient = {
  async get(path: string) {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`GET ${path} failed with ${response.status}`);
    }
    return response.json() as Promise<unknown>;
  },
  async post(path: string, body: unknown, headers: Record<string, string> = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...headers },
      method: 'POST',
    });
    if (!response.ok) {
      throw new Error(`POST ${path} failed with ${response.status}`);
    }
    return response.json() as Promise<unknown>;
  },
};
