import { getSyncApi } from './host.js';
import {
  backoffDelayMs,
  incrementAttempts,
  listPendingMutations,
  markMutationApplied,
  markMutationFailed,
} from './outbox.js';
import { isPaymentCaptureExpired } from './pos.js';
import type { MutationResult, SyncMutation } from './types.js';

export interface DrainResult {
  drained: number;
  applied: number;
  duplicates: number;
  failed: number;
  stoppedOn: 'none' | 'conflict' | 'failed' | 'transient';
}

/**
 * Drain the outbox. One worker at a time, in seq order.
 * Stop the whole flush on a non-permanent error — do not skip
 * ahead, or a delete overtakes its create. Permanent 4xx goes
 * to `failed` with a visible reason, not infinite retry.
 * Push before pull: the caller must drain first, then pull.
 *
 * Phase 1: the whole pending batch goes in ONE POST /sync/mutations
 * call (up to 100 entries). The server returns one result per entry,
 * in order. A 72h-expired pending payment is never sent: it is
 * marked failed locally with SYNC_PAYMENT_EXPIRED (the seller bears
 * it) instead of being silently dropped or retried forever.
 */
export async function drainOutbox(orgId: string): Promise<DrainResult> {
  const pending = await listPendingMutations();
  const result: DrainResult = {
    drained: 0,
    applied: 0,
    duplicates: 0,
    failed: 0,
    stoppedOn: 'none',
  };
  if (pending.length === 0) return result;

  // Expired pending payments never leave the phone.
  const sendable: SyncMutation[] = [];
  for (const mutation of pending) {
    if (mutation.entity === 'customer_payment' && mutation.op === 'create') {
      const capturedAt =
        (mutation.patch['capturedAt'] as string | undefined) ??
        mutation.clientTimestamp;
      if (capturedAt && isPaymentCaptureExpired(capturedAt)) {
        await markMutationFailed(
          mutation.id,
          'SYNC_PAYMENT_EXPIRED: this pending payment expired (72 hours after capture) and was not posted.',
        );
        result.failed += 1;
        continue;
      }
    }
    sendable.push(mutation);
  }
  if (sendable.length === 0) return result;

  const batch = sendable.slice(0, 100);
  let response: { results: MutationResult[] };
  try {
    response = (await getSyncApi().postMutations(batch, orgId)) as unknown as {
      results: MutationResult[];
    };
  } catch {
    // Transient error: stop, keep the entries pending, retry later
    // with backoff. Do not mark anything failed on a network error.
    await incrementAttempts(batch[0]!.id);
    result.stoppedOn = 'transient';
    return result;
  }

  const byId = new Map(response.results.map((r) => [r.id, r]));
  for (const mutation of batch) {
    const entry = byId.get(mutation.id);
    result.drained += 1;
    if (!entry) {
      // Server answered without this entry: treat as transient, keep pending.
      result.stoppedOn = 'transient';
      break;
    }
    if (entry.status === 'applied' || entry.status === 'duplicate') {
      await markMutationApplied(mutation.id);
      if (entry.status === 'applied') result.applied += 1;
      else result.duplicates += 1;
      continue;
    }
    // Conflict or failed: visible reason, stop the flush (later
    // entries may depend on this one — e.g. a payment on its invoice).
    await markMutationFailed(
      mutation.id,
      entry.reason ?? entry.reasonCode ?? 'failed',
    );
    result.failed += 1;
    result.stoppedOn = entry.status === 'conflict' ? 'conflict' : 'failed';
    break;
  }
  return result;
}

/** Delay before the next drain attempt after a transient failure. */
export async function waitForRetry(attempts: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, backoffDelayMs(attempts)));
}
