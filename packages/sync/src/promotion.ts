import { getSyncApi } from './host.js';
import { SyncApiError } from './api.js';
import { drainOutbox } from './mutations.js';
import {
  CheckpointExpiredError,
  pullSince,
  replaceLocalStore,
} from './checkpoint.js';
import {
  assertApplyOwner,
  assertNotSwitching,
  getActiveEngineName,
} from './engine.js';
import type {
  BootstrapResponse,
  PromotionResult,
  RecoverCaptureResponse,
  SyncChange,
  SyncHealthResponse,
} from './types.js';

/**
 * Phase 3 promotion wiring.
 *
 * Flow: drain the outbox first (captures land as CAPTURED), then
 * promote each pending capture by its server capture id
 * (POST /sync/captures/:id/promote). The phone knows the capture
 * ids from the mutation results it stored at replay time
 * (`serverEntity.id` of a capture result IS the capture id).
 * Promotion is explicit and per capture: a FAILED promotion shows
 * its server reason and stays retryable — it never blocks the
 * outbox behind it and is never retried forever automatically.
 *
 * Phase 3 — the lease: a promote claims the capture first
 * (PROMOTING + a 15-minute lease). A second promote of the same
 * capture — this phone retrying too fast, or another device —
 * gets 409 SYNC_PROMOTION_IN_FLIGHT and lands in `inFlight`,
 * not in `failed`: it is not a failure, it means "someone is
 * already promoting this". The phone must NOT hammer it; it
 * should show "posting…" and re-check later. If the lease went
 * stale (the promoter crashed mid-saga), `recoverStaleCapture`
 * returns the capture to FAILED so it can be promoted again.
 *
 * Phase 3 — transfer / adjustment: they promote server-side now.
 * A transfer capture line carries BOTH `fromLocationId` and
 * `toLocationId` in its patch; an adjustment capture carries a
 * patch-level `direction` (`gain` / `loss`) with its single
 * location. The phone sends the same capture shape as any other
 * stock capture — the server resolves the sides.
 */

export interface PromotePendingResult {
  promoted: { captureId: string; postedDocumentId: string | null; postedNumber: string | null }[];
  failed: { captureId: string; reasonCode?: string; reason?: string }[];
  /** A promote is already in flight for this capture (409) — not a failure, re-check later. */
  inFlight: string[];
  expired: string[];
}

/** Promote captures one by one, in order. Invoice captures must go before their payment captures. */
export async function promotePendingCaptures(
  orgId: string,
  captureIds: string[],
): Promise<PromotePendingResult> {
  const result: PromotePendingResult = { promoted: [], failed: [], inFlight: [], expired: [] };
  for (const captureId of captureIds) {
    let response: PromotionResult;
    try {
      response = (await getSyncApi().promoteCapture(captureId, orgId)) as unknown as PromotionResult;
    } catch (err) {
      // 409: another promote holds the lease for this capture.
      // Not a failure — record it and move on to the next capture.
      if (err instanceof SyncApiError && err.status === 409) {
        result.inFlight.push(captureId);
        continue;
      }
      // Transient error: stop, keep the rest pending, retry later.
      break;
    }
    if (response.status === 'PROMOTED') {
      result.promoted.push({
        captureId,
        postedDocumentId: response.postedDocumentId,
        postedNumber: response.postedNumber,
      });
    } else if (response.status === 'PROMOTING') {
      // The server accepted the claim but the saga is still
      // running (only reachable on a retry racing the first
      // promote) — treat it like in-flight, not failed.
      result.inFlight.push(captureId);
    } else if (response.status === 'EXPIRED') {
      result.expired.push(captureId);
    } else {
      result.failed.push({
        captureId,
        reasonCode: response.reasonCode,
        reason: response.reason,
      });
    }
  }
  return result;
}

/**
 * Phase 3 — recover one capture whose promotion lease went stale.
 * Returns `'recovered'` (back to FAILED, retryable), `'live'`
 * (the lease is still held — someone is promoting it right now,
 * do not retry yet), or `'unchanged'` (the capture is not
 * PROMOTING and holds no lease). A 404 means the capture does not
 * exist for this tenant — the caller must not invent the id.
 */
export async function recoverStaleCapture(
  orgId: string,
  captureId: string,
): Promise<'recovered' | 'live' | 'unchanged'> {
  try {
    const response = (await getSyncApi().recoverCapture(
      captureId,
      orgId,
    )) as unknown as RecoverCaptureResponse;
    if (response.status === 'FAILED' && response.reasonCode === 'SYNC_PROMOTION_STALE_LEASE') {
      return 'recovered';
    }
    return 'unchanged';
  } catch (err) {
    if (err instanceof SyncApiError && err.status === 409) return 'live';
    throw err;
  }
}

/** Recover every in-flight capture that will let go, then report which came back retryable. */
export async function recoverStalePromotions(
  orgId: string,
  captureIds: string[],
): Promise<{ recovered: string[]; live: string[]; unchanged: string[] }> {
  const out = { recovered: [], live: [], unchanged: [] } as {
    recovered: string[];
    live: string[];
    unchanged: string[];
  };
  for (const captureId of captureIds) {
    out[await recoverStaleCapture(orgId, captureId)].push(captureId);
  }
  return out;
}

/** Drain the outbox, then promote the captures the drain just stored. Returns both outcomes. */
export async function drainAndPromote(
  orgId: string,
  captureIds: string[],
): Promise<{ drained: Awaited<ReturnType<typeof drainOutbox>>; promoted: PromotePendingResult }> {
  // A switch must not interleave with drain/promote: the outbox is
  // engine-independent, but a bootstrap mid-drain could replace
  // the capture rows the drain just stored.
  assertNotSwitching();
  const drained = await drainOutbox(orgId);
  if (drained.stoppedOn !== 'none') return { drained, promoted: { promoted: [], failed: [], inFlight: [], expired: [] } };
  const promoted = await promotePendingCaptures(orgId, captureIds);
  return { drained, promoted };
}

/**
 * Bootstrap (full resync). Pages GET /sync/bootstrap from the
 * beginning and returns every change + the final checkpoint.
 *
 * The caller MUST replace its local store with these changes in
 * one local transaction and only then advance its checkpoint —
 * this helper does not wipe anything itself (wiping on a partial
 * page would lose data). A device calls this on first sync, on a
 * 410 from pull, or when its scope changes.
 */
export async function bootstrapDevice(
  tenantId: string,
  userId: string,
  deviceId: string,
  orgId: string,
): Promise<{ changes: SyncChange[]; checkpoint: string; counts: Record<string, number>; pendingCount: number }> {
  const changes: SyncChange[] = [];
  let cursor: string | null = null;
  let checkpoint = '0';
  let counts: Record<string, number> = {};
  let pendingCount = 0;
  for (let page = 0; page < 1000; page++) {
    const response = (await getSyncApi().bootstrap(cursor, 500, deviceId, orgId)) as unknown as BootstrapResponse;
    changes.push(...response.changes);
    checkpoint = response.checkpoint;
    counts = response.counts;
    pendingCount = response.pendingCount;
    if (!response.hasMore) break;
    cursor = response.checkpoint;
  }
  void tenantId;
  void userId;
  return { changes, checkpoint, counts, pendingCount };
}

/**
 * Pull, or bootstrap when the checkpoint expired (410).
 *
 * SyncEngine Phase 2 — call-site-only change: this goes through
 * the ACTIVE engine (src/lib/sync/engine.ts). When PowerSync owns
 * inbound sync there is nothing to pull — its stream is live — so
 * this returns 'pulled' without touching the checkpoint path.
 * When checkpoint owns it, the pull runs under the owner guard
 * and a 410 bootstraps via the single transactional helper
 * `replaceLocalStore` (checkpoint.ts) — the old caller-supplied
 * `replaceLocalStore` callback is gone, so the "apply in one
 * transaction" rule can no longer be forgotten by a caller.
 * Returns 'pulled' or 'bootstrapped'.
 *
 * Phase 3 — what bootstrap does NOT do: it replaces the local
 * copy of SERVER data only. It never drops the outbox, the
 * pending local captures, or the attachment queue — a capture
 * the phone created offline but has not drained yet is still
 * owed to the server after a resync, and the server's bootstrap
 * changes do not include capture rows. Call
 * `bootstrapAndReportHealth` when the UI needs the pending /
 * failed counts right after a resync.
 */
export async function pullOrBootstrap(
  tenantId: string,
  userId: string,
  deviceId: string,
  orgId: string,
): Promise<'pulled' | 'bootstrapped'> {
  assertNotSwitching();
  if (getActiveEngineName() === 'powersync') {
    // Live stream owns inbound sync — nothing to pull.
    return 'pulled';
  }
  assertApplyOwner('checkpoint');
  try {
    await pullSince(tenantId, userId, deviceId);
    return 'pulled';
  } catch (err) {
    if (!(err instanceof CheckpointExpiredError)) throw err;
    const snapshot = await bootstrapDevice(tenantId, userId, deviceId, orgId);
    await replaceLocalStore(
      snapshot.changes,
      snapshot.checkpoint,
      tenantId,
      userId,
      deviceId,
    );
    return 'bootstrapped';
  }
}

/**
 * Phase 3 — bootstrap, then ask the server how the tenant stands:
 * captures still pending promotion, failed ones, stale leases,
 * unconfirmed attachments, and the last reconciliation run. The
 * phone shows this after a resync so a user who just re-synced a
 * new device can see what is still owed, instead of a bare
 * "synced" that hides pending captures.
 */
export async function bootstrapAndReportHealth(
  tenantId: string,
  userId: string,
  deviceId: string,
  orgId: string,
): Promise<{ mode: 'pulled' | 'bootstrapped'; health: SyncHealthResponse }> {
  const mode = await pullOrBootstrap(tenantId, userId, deviceId, orgId);
  const health = (await getSyncApi().getSyncHealth(orgId)) as unknown as SyncHealthResponse;
  return { mode, health };
}
