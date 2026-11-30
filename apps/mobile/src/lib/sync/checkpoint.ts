import { getDb } from '../db/client';
import { syncApi } from '../../api/sync';
import type { PullResponse } from './types';

/**
 * Checkpoint / delta pull (fallback path, no PowerSync).
 * Checkpoint is opaque and monotonic. Advance it ONLY after the
 * pulled changes are durably applied in the same local transaction.
 * Never advance it while the upload queue is non-empty.
 * 410 Gone means the checkpoint expired — bootstrap from scratch.
 */
export function getCheckpoint(tenantId: string, userId: string, deviceId: string) {
  const row = getDb().getFirstSync(
    'SELECT last_checkpoint FROM sync_state WHERE tenant_id = ? AND user_id = ? AND device_id = ?',
    [tenantId, userId, deviceId],
  ) as { last_checkpoint?: string } | null;
  return row?.last_checkpoint ?? null;
}

export async function pullSince(tenantId: string, userId: string, deviceId: string) {
  const checkpoint = getCheckpoint(tenantId, userId, deviceId);
  const response = (await syncApi.pull(checkpoint)) as unknown as PullResponse;
  if ((response as unknown as { error?: string }).error === 'checkpoint_expired') {
    throw new Error('CHECKPOINT_EXPIRED');
  }
  // Apply changes + set checkpoint atomically in Phase 1.
  // Scaffold only: the apply step is not implemented yet.
  return response;
}
