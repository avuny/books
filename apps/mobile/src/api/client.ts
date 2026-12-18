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

/** One per-field issue from a 422 request-validation body. */
export interface ApiValidationIssue {
  path: (string | number)[];
  code: string;
  message: string;
}

export interface ApiErrorOptions {
  /** Domain error code from the server body (`CUSTOMER_PAYMENT_…`, `VALIDATION_ERROR`). */
  code?: string | null;
  /** Localised reason from the server body. */
  serverMessage?: string | null;
  /** Per-field issues for 422 request-validation errors. */
  validationErrors?: ApiValidationIssue[];
}

/**
 * An HTTP failure. The server's error body is read and carried on the
 * error — domain errors arrive as `{ success: false, code, message,
 * type: "domain" }` (`handleResult` in `@avuny/hono`) and request
 * validation failures as `{ success: false, type: "validation", code:
 * "VALIDATION_ERROR", message, errors: [{ path, code, message }] }`
 * (422, `createOpenAPIRouter`). `message` is the server's reason when
 * the body carried one, so containers can show it instead of a generic
 * string; `code` lets them map to the contracts error copy
 * (`<module>:errors.<CODE>`). The technical `METHOD path failed with
 * status` string is only the fallback, and must never be shown to the
 * user (see `src/lib/api-errors.ts`).
 */
export class ApiError extends Error {
  status: number;
  code: string | null;
  serverMessage: string | null;
  validationErrors: ApiValidationIssue[];
  constructor(
    method: string,
    path: string,
    status: number,
    options: ApiErrorOptions = {},
  ) {
    super(options.serverMessage ?? `${method} ${path} failed with ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = options.code ?? null;
    this.serverMessage = options.serverMessage ?? null;
    this.validationErrors = options.validationErrors ?? [];
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Read the server's error body (if any) into an ApiError. */
async function apiErrorFromResponse(
  method: string,
  path: string,
  response: Response,
): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = (await response.json()) as unknown;
  } catch {
    // No readable body (empty or non-JSON): the status is all we have.
    return new ApiError(method, path, response.status);
  }
  if (!isRecord(body)) {
    return new ApiError(method, path, response.status);
  }
  const code = typeof body.code === 'string' ? body.code : null;
  const serverMessage =
    typeof body.message === 'string' ? body.message : null;
  const validationErrors: ApiValidationIssue[] = Array.isArray(body.errors)
    ? body.errors.filter(isRecord).flatMap((issue) => {
        if (
          typeof issue.code !== 'string' ||
          typeof issue.message !== 'string' ||
          !Array.isArray(issue.path)
        ) {
          return [];
        }
        return [
          {
            path: (issue.path as unknown[]).filter(
              (segment): segment is string | number =>
                typeof segment === 'string' || typeof segment === 'number',
            ),
            code: issue.code,
            message: issue.message,
          },
        ];
      })
    : [];
  return new ApiError(method, path, response.status, {
    code,
    serverMessage,
    validationErrors,
  });
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Accept: 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...extra,
  };
}

async function handleResponse(method: string, path: string, response: Response) {
  if (!response.ok) {
    throw await apiErrorFromResponse(method, path, response);
  }
  try {
    // `await` (not a bare return) so a rejected body parse is caught below.
    return (await response.json()) as unknown;
  } catch {
    // The server answered but the body is not JSON. The request
    // reached the server, so this is an ApiError — never a transport
    // failure (the offline-capture fallback keys off that
    // distinction: a non-ApiError throw means "never reached the
    // server", which is false here).
    throw new ApiError(method, path, response.status, {
      code: 'INVALID_RESPONSE',
    });
  }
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
