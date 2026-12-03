import type { SyncMutation } from './types.js';

/**
 * Sync surface — the Phase 1 + Phase 2 + Phase 3 server APIs in apps/server
 * (POST /sync/mutations, GET /sync/pull, GET /sync/status,
 * POST /sync/captures/:id/promote, GET /sync/bootstrap,
 * GET|POST /sync/conflicts/:mutationId[/resolve],
 * POST /sync/attachments/presign,
 * POST /sync/attachments/{key}/confirm, POST /sync/captures/:id/recover,
 * GET /sync/health, POST /sync/reconciliation/run,
 * GET /sync/powersync/token).
 * Do NOT retrofit sync semantics into CRUD endpoints.
 *
 * Auth: the app's HTTP client sends the Bearer token on every call.
 * The tenant is the orgId in the URL path — never a client-supplied
 * body field. Paths follow the lead-module pattern: the router is
 * mounted at `/sync` and each route carries its full
 * `/organizations/{orgId}/sync/...` path, so the final URL is
 * `{API_URL}/sync/organizations/{orgId}/sync/mutations`.
 *
 * Idempotency: every mutation's `id` is its idempotency key. For a
 * single-mutation batch the same value is also sent as the
 * `Idempotency-Key` header; the server requires them to match.
 *
 * The transport is injected: `createSyncApi(http)` takes the app's
 * HTTP client (`get` / `post`), which owns auth, the base URL and
 * error mapping. Transport failures surface as `SyncApiError`
 * (with `status`); the app's adapter maps its own error type onto
 * it. The sync logic never imports the app's API client.
 */

/** Minimal HTTP surface the sync API needs from its host app. */
export interface SyncHttpClient {
  get(path: string): Promise<unknown>;
  post(
    path: string,
    body?: unknown,
    extraHeaders?: Record<string, string>,
  ): Promise<unknown>;
}

/** An HTTP failure from the sync API. The app's transport maps its own error type onto this. */
export class SyncApiError extends Error {
  status: number;
  constructor(method: string, path: string, status: number) {
    super(`${method} ${path} failed with ${status}`);
    this.name = 'SyncApiError';
    this.status = status;
  }
}

/** The sync API surface, bound to an injected HTTP client. */
export interface SyncApi {
  postMutations: (mutations: SyncMutation[], orgId: string) => Promise<unknown>;
  pull: (
    checkpoint: string | null,
    limit?: number,
    deviceId?: string,
    orgId?: string,
  ) => Promise<unknown>;
  status: (deviceId: string, orgId: string) => Promise<unknown>;
  bootstrap: (
    cursor: string | null,
    limit?: number,
    deviceId?: string,
    orgId?: string,
  ) => Promise<unknown>;
  promoteCapture: (captureId: string, orgId: string) => Promise<unknown>;
  getConflict: (mutationId: string, orgId: string) => Promise<unknown>;
  resolveConflict: (
    mutationId: string,
    orgId: string,
    body: {
      resolutionId: string;
      resolution: 'keepMine' | 'keepTheirs' | 'merge';
      patch?: Record<string, unknown>;
    },
  ) => Promise<unknown>;
  presignAttachment: (
    orgId: string,
    body: {
      fileName: string;
      contentType: string;
      sizeBytes: number;
      entity?: string;
      entityId?: string;
    },
  ) => Promise<unknown>;
  confirmAttachment: (
    orgId: string,
    key: string,
    body: {
      parentEntity: string;
      parentEntityId: string;
      contentType?: string;
      sizeBytes?: number;
    },
  ) => Promise<unknown>;
  recoverCapture: (captureId: string, orgId: string) => Promise<unknown>;
  getSyncHealth: (orgId: string) => Promise<unknown>;
  runReconciliation: (orgId: string) => Promise<unknown>;
  getPowerSyncToken: (orgId: string) => Promise<unknown>;
}

export function createSyncApi(http: SyncHttpClient): SyncApi {
  return {
    postMutations: (mutations: SyncMutation[], orgId: string) =>
      http.post(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/mutations`,
        { mutations },
        // Batch posts carry one key per entry in the body; the header
        // is only meaningful (and only sent) for a single entry.
        mutations.length === 1 && mutations[0]
          ? { 'Idempotency-Key': mutations[0].id }
          : {},
      ),
    pull: (
      checkpoint: string | null,
      limit = 500,
      deviceId?: string,
      orgId?: string,
    ) =>
      http.get(
        `/sync/organizations/${encodeURIComponent(orgId ?? '')}/sync/pull?checkpoint=${encodeURIComponent(checkpoint ?? '')}&limit=${limit}${
          deviceId ? `&deviceId=${encodeURIComponent(deviceId)}` : ''
        }`,
      ),
    status: (deviceId: string, orgId: string) =>
      http.get(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/status?deviceId=${encodeURIComponent(deviceId)}`,
      ),
    /**
     * Phase 2 — implemented on the server. Full snapshot for a new
     * device / expired checkpoint (410 from pull) / new scope. It
     * never 410s. Page with `cursor` (a change_id) until
     * `hasMore` is false; the caller replaces its local store and
     * advances its checkpoint only after durably applying a page.
     */
    bootstrap: (
      cursor: string | null,
      limit = 500,
      deviceId?: string,
      orgId?: string,
    ) =>
      http.get(
        `/sync/organizations/${encodeURIComponent(orgId ?? '')}/sync/bootstrap?cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}${
          deviceId ? `&deviceId=${encodeURIComponent(deviceId)}` : ''
        }`,
      ),
    /**
     * Promote one capture to its posted domain document (invoice /
     * payment / stock movement). A promotion failure is data, not an
     * HTTP error: the response carries status FAILED + the domain
     * reasonCode. A replay of a PROMOTED capture returns its original
     * posted document id, never a second posting.
     */
    promoteCapture: (captureId: string, orgId: string) =>
      http.post(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/captures/${encodeURIComponent(captureId)}/promote`,
        {},
      ),
    /** Inspect a version conflict (server row, diff, rule). */
    getConflict: (mutationId: string, orgId: string) =>
      http.get(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/conflicts/${encodeURIComponent(mutationId)}`,
      ),
    /**
     * Resolve a version conflict. `resolutionId` is a fresh UUIDv7 and
     * IS the idempotency key for the resolution; a replay returns the
     * stored outcome as `duplicate`. merge requires `patch`.
     */
    resolveConflict: (
      mutationId: string,
      orgId: string,
      body: {
        resolutionId: string;
        resolution: 'keepMine' | 'keepTheirs' | 'merge';
        patch?: Record<string, unknown>;
      },
    ) =>
      http.post(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/conflicts/${encodeURIComponent(mutationId)}/resolve`,
        body,
      ),
    /**
     * Presigned PUT URL for one attachment (photo / PDF / receipt).
     * The file never passes through the API: PUT the raw bytes to
     * `uploadUrl` with Content-Type set, then confirm the returned
     * `key` (confirmSyncAttachment below). 503 when storage is not
     * configured on the server. Phase 3: the server persists a
     * `sync_attachments` row at presign and returns its
     * `attachmentId`; an upload that is never confirmed stays
     * unreferenced and is surfaced by GET /sync/health.
     */
    presignAttachment: (
      orgId: string,
      body: {
        fileName: string;
        contentType: string;
        sizeBytes: number;
        entity?: string;
        entityId?: string;
      },
    ) =>
      http.post(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/attachments/presign`,
        body,
      ),
    /**
     * Phase 3 — confirm a presigned upload. The server verifies the
     * object in storage with a signed HEAD (exists, unexpired,
     * size/type match) and links it to its parent record
     * (`parentEntity` / `parentEntityId` are required). The `key` is
     * the server-chosen object key from presign and contains slashes,
     * so it MUST be URL-encoded (encodeURIComponent turns `/` into
     * `%2F`, which stays one path segment). Idempotent: confirming an
     * already-CONFIRMED attachment returns it unchanged.
     */
    confirmAttachment: (
      orgId: string,
      key: string,
      body: {
        parentEntity: string;
        parentEntityId: string;
        contentType?: string;
        sizeBytes?: number;
      },
    ) =>
      http.post(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/attachments/${encodeURIComponent(key)}/confirm`,
        body,
      ),
    /**
     * Phase 3 — recover a capture whose promotion lease went stale
     * (a promote that crashed mid-saga). Returns the capture FAILED
     * and retryable. A live lease is refused with 409
     * SYNC_PROMOTION_IN_FLIGHT; a capture that is not PROMOTING is
     * returned unchanged. Recover never deletes documents and never
     * re-runs the saga.
     */
    recoverCapture: (captureId: string, orgId: string) =>
      http.post(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/captures/${encodeURIComponent(captureId)}/recover`,
        {},
      ),
    /**
     * Phase 3 — sync health for this tenant: captures by status,
     * stale PROMOTING leases, pending/failed counts, unconfirmed
     * attachments, last sync per device, latest reconciliation run,
     * and the hash-chained audit log verdict.
     */
    getSyncHealth: (orgId: string) =>
      http.get(`/sync/organizations/${encodeURIComponent(orgId)}/sync/health`),
    /**
     * Phase 3 — run the reconciliation job now (the daily run is the
     * `sync_reconciliation` scheduled job). Read-only: drift is
     * flagged in the findings, never auto-corrected.
     */
    runReconciliation: (orgId: string) =>
      http.post(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/reconciliation/run`,
        {},
      ),
    /**
     * Phase 3 — PowerSync connector token. Short-lived JWT the phone
     * presents to PowerSync; `endpoint` is the PowerSync endpoint to
     * connect to (null when unset — the app's own config applies).
     * 503 SYNC_POWERSYNC_NOT_CONFIGURED when the server has no
     * PowerSync key: the phone keeps using checkpoint pull.
     */
    getPowerSyncToken: (orgId: string) =>
      http.get(
        `/sync/organizations/${encodeURIComponent(orgId)}/sync/powersync/token`,
      ),
  };
}
