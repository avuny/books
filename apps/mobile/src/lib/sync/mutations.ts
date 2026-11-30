import { syncApi } from '../../api/sync';
import {
  listPendingMutations,
  markMutationApplied,
  markMutationFailed,
} from '../db/outbox';
import type { MutationResult } from './types';

/**
 * Drain the outbox. One worker at a time, in seq order.
 * Stop the whole flush on a non-permanent error — do not skip
 * ahead, or a delete overtakes its create. Permanent 4xx goes
 * to `failed` with a visible reason, not infinite retry.
 * Push before pull: the caller must drain first, then pull.
 */
export async function drainOutbox(): Promise<void> {
  const pending = listPendingMutations();
  for (const mutation of pending) {
    try {
      const results = (await syncApi.postMutations([mutation])) as unknown as {
        results: MutationResult[];
      };
      const result = results.results[0];
      if (!result) {
        return;
      }
      if (result.status === 'applied' || result.status === 'duplicate') {
        markMutationApplied(mutation.id);
      } else if (result.status === 'conflict') {
        markMutationFailed(mutation.id, result.reason ?? 'VERSION_CONFLICT');
        return;
      } else {
        markMutationFailed(mutation.id, result.reason ?? 'failed');
        return;
      }
    } catch {
      // Transient error: stop, keep the entry pending, retry later.
      return;
    }
  }
}
