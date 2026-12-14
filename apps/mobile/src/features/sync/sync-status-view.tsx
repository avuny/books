/**
 * Re-export shim (Phase 2 reconciliation).
 *
 * Phase 1 created this file as a second copy of the sync status
 * view; the canonical implementation lives in
 * `src/lib/sync/sync-status-view.tsx` (it existed on the scaffold
 * all along). Import from either path — this file adds nothing, so
 * the two can never drift apart again.
 */
export { SyncStatusView, type SyncStatusViewProps } from '../../lib/sync/sync-status-view';
export { SyncStatusView as default } from '../../lib/sync/sync-status-view';
