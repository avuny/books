/**
 * Durable outbox — re-exported from `@avuny/sync`. The side-effect
 * import wires the app into the package (see lib/sync/host.ts)
 * before any sync function runs.
 */
import '../sync/host';

export {
  backoffDelayMs,
  enqueueMutation,
  enqueueWithLocalRecord,
  getOutboxCounts,
  incrementAttempts,
  listFailedMutations,
  listPendingMutations,
  markMutationApplied,
  markMutationFailed,
  retryMutation,
  type LocalTx,
} from '@avuny/sync';
