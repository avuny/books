import { apiClient } from './client';
import type { SyncMutation } from '../lib/sync/types';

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
 * Auth: the client sends the Bearer token set via
 * `setAuthToken` (src/api/client.ts) on every call. The tenant is
 * the orgId in the URL path — never a client-supplied body field.
 * Paths follow the lead-module pattern: the router is mounted at
 * `/sync` and each route carries its full
 * `/organizations/{orgId}/sync/...` path, so the final URL is
 * `{EXPO_PUBLIC_API_URL}/sync/organizations/{orgId}/sync/mutations`.
 *
 * Idempotency: every mutation's `id` is its idempotency key. For a
 * single-mutation batch the same value is also sent as the
 * `Idempotency-Key` header; the server requires them to match.
 */
export const syncApi = {
  postMutations: (mutations: SyncMutation[], orgId: string) =>
    apiClient.post(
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
    apiClient.get(
      `/sync/organizations/${encodeURIComponent(orgId ?? '')}/sync/pull?checkpoint=${encodeURIComponent(checkpoint ?? '')}&limit=${limit}${
        deviceId ? `&deviceId=${encodeURIComponent(deviceId)}` : ''
      }`,
    ),
  status: (deviceId: string, orgId: string) =>
    apiClient.get(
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
    apiClient.get(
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
    apiClient.post(
      `/sync/organizations/${encodeURIComponent(orgId)}/sync/captures/${encodeURIComponent(captureId)}/promote`,
      {},
    ),
  /** Inspect a version conflict (server row, diff, rule). */
  getConflict: (mutationId: string, orgId: string) =>
    apiClient.get(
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
    body: { resolutionId: string; resolution: 'keepMine' | 'keepTheirs' | 'merge'; patch?: Record<string, unknown> },
  ) =>
    apiClient.post(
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
    body: { fileName: string; contentType: string; sizeBytes: number; entity?: string; entityId?: string },
  ) =>
    apiClient.post(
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
    body: { parentEntity: string; parentEntityId: string; contentType?: string; sizeBytes?: number },
  ) =>
    apiClient.post(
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
    apiClient.post(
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
    apiClient.get(`/sync/organizations/${encodeURIComponent(orgId)}/sync/health`),
  /**
   * Phase 3 — run the reconciliation job now (the daily run is the
   * `sync_reconciliation` scheduled job). Read-only: drift is
   * flagged in the findings, never auto-corrected.
   */
  runReconciliation: (orgId: string) =>
    apiClient.post(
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
    apiClient.get(
      `/sync/organizations/${encodeURIComponent(orgId)}/sync/powersync/token`,
    ),
};
