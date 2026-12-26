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

/**
 * The server's root mounts, copied from `app.route(...)` in `apps/server/src/api/routes.ts`
 * (#1265).
 *
 * Every online call is mounted under one of these. A path that starts with anything else is a
 * 404 the screen renders as an empty list: 42 call sites in the mobile data layer shipped that
 * way because the client took a path and prefixed only `/api`, so `/organizations/{orgId}/items`
 * went to a mount that does not exist while the server mounts items at `/item/organizations/...`.
 *
 * `scripts/check-module-roots.mjs` (run by `pnpm test`) reads the route file and fails when this
 * list drifts from it, and fails on any call in this app the server does not serve - a first
 * segment that is not a mount, or an `/organizations/<id>/<segment>` whose segment those mounts do
 * not serve, which is the shape #1265 is made of. The mistake is caught in a test, not on a device.
 */
export const MODULE_ROOTS = [
  '/accounting', '/activity', '/admin', '/assemblyCostType', '/assemblyOrder', '/attachment',
  '/attendance', '/auth', '/batch', '/billOfMaterials', '/billing', '/businessApplications',
  '/campaign', '/customerPayment', '/dashboard', '/dataExchange', '/employee', '/expenses',
  '/geo', '/inventoryAdjustment', '/inventoryCosting', '/inventoryTransfer', '/item', '/itemCategory',
  '/lead', '/leave', '/onboarding', '/operationalBranch', '/opportunity', '/orgStructure', '/organization-invitations',
  '/organization-users', '/organizationFeature', '/organizationModule', '/organizations', '/otp', '/party',
  '/paymentAccount', '/paymentTerm', '/performance', '/posSale', '/purchaseOrder', '/purchaseReceipt',
  '/purchaseReturn', '/purchaseShipment', '/recruitment', '/reports', '/roles', '/salesCreditNote',
  '/salesDelivery', '/salesInvoice', '/salesOrder', '/salesReturn', '/self-service', '/sidebar',
  '/stockMovement', '/supplierCreditNote', '/sync', '/tax', '/training', '/unit',
  '/unitCollection', '/unitConversion', '/users', '/vendorBill', '/vendorPayment', '/warehouse',
  '/warehouseLocation',
] as const;

export type ModuleRoot = (typeof MODULE_ROOTS)[number];

const MODULE_ROOT_SET: ReadonlySet<string> = new Set(MODULE_ROOTS);

/**
 * A path under its server module root: `modulePath('/item', '/organizations/{orgId}/items')`.
 *
 * Use this instead of a bare path. It throws on a root the server does not mount, because a wrong
 * root is a 404 the screen cannot explain and failing here is cheaper than failing on a device.
 */
export function modulePath(root: ModuleRoot, tail: string): string {
  if (!MODULE_ROOT_SET.has(root as string)) {
    throw new Error(`modulePath: ${root} is not a server module root (#1265)`);
  }
  return `${root}${tail.startsWith('/') ? tail : `/${tail}`}`;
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
