/**
 * Online API client. Same Hono OpenAPI contract as web.
 * Web generates its client with Orval into apps/web/src/api (not
 * committed — see the survey in docs/modules/mobile/SPEC.md).
 * Mobile uses the same OpenAPI document, but generates nothing from it yet: this client is
 * hand-written, and `scripts/generate-openapi-client.ts` is a scaffold that throws on purpose
 * until Phase 1 (docs/modules/mobile/IMPLEMENTATION-PLAN.md).
 * Offline reads do NOT go through here — they read SQLite.
 *
 * EXPO_PUBLIC_API_URL must include the `/api` prefix
 * (e.g. `https://api.example.com/api`): the server mounts every
 * route under `/api` (apps/server/src/api/routes.ts), and the sync
 * surface lives at `/api/sync/organizations/{orgId}/sync/...`.
 * A base URL without `/api` gets 404s on every call.
 */
import { resolveLocale } from '@avuny/i18n';
import i18n from '../i18n';

const baseUrl = process.env.EXPO_PUBLIC_API_URL;

if (!baseUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not set. See .env.example.');
}

/** Bearer token for the signed-in user. Set it after sign-in, clear it on sign-out. Never log it. */
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  constructor(
    method: string,
    path: string,
    status: number,
  ) {
    super(`${method} ${path} failed with ${status}`);
    this.name = 'ApiError';
    this.status = status;
  }
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Accept: 'application/json',
    // The server localises what it owns — error messages and the
    // workspace destination labels behind the More rows (#1286) —
    // from Accept-Language, exactly as web sends it. Without this
    // header an Arabic session still gets English labels back.
    // Read per request so a language switch applies immediately.
    'Accept-Language': resolveLocale(i18n.language),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...extra,
  };
}

async function handleResponse(method: string, path: string, response: Response) {
  if (!response.ok) {
    throw new ApiError(method, path, response.status);
  }
  return response.json() as Promise<unknown>;
}

export const apiClient = {
  async get(path: string) {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: headers(),
    });
    return handleResponse('GET', path, response);
  },
  async post(path: string, body: unknown, extraHeaders: Record<string, string> = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...headers(extraHeaders) },
      method: 'POST',
    });
    return handleResponse('POST', path, response);
  },
};
