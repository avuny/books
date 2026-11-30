import { apiClient } from './client';
import type { SyncMutation } from '../lib/sync/types';

/**
 * Sync surface. Do NOT retrofit sync semantics into CRUD endpoints.
 * These are the new server APIs defined in
 * docs/modules/mobile/OFFLINE-SYNC-PLAN.md — they do not exist yet
 * on the server. Every call here is scaffold-only until Phase 1
 * lands them in apps/server.
 */
export const syncApi = {
  postMutations: (mutations: SyncMutation[]) =>
    apiClient.post('/sync/mutations', { mutations }),
  pull: (checkpoint: string | null, limit = 500) =>
    apiClient.get(
      `/sync/pull?checkpoint=${encodeURIComponent(checkpoint ?? '')}&limit=${limit}`,
    ),
  bootstrap: (tenantId: string) =>
    apiClient.get(`/sync/bootstrap?tenantId=${encodeURIComponent(tenantId)}`),
  status: () => apiClient.get('/sync/status'),
};
