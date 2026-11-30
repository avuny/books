/** Sync types. Field names match docs/modules/mobile/OFFLINE-SYNC-PLAN.md. */
export type SyncOp = 'create' | 'update' | 'delete';

export interface SyncMutation {
  id: string;
  entity: string;
  entityId: string;
  op: SyncOp;
  patch: Record<string, unknown>;
  baseVersion?: number;
  schemaVersion: number;
  deviceId?: string;
  clientTimestamp?: string;
}

export type MutationResultStatus = 'applied' | 'duplicate' | 'conflict' | 'failed';

export interface MutationResult {
  id: string;
  status: MutationResultStatus;
  serverVersion?: number;
  reason?: string;
}

export interface SyncChange {
  entity: string;
  id: string;
  op: 'upsert' | 'delete';
  data?: Record<string, unknown>;
  version: number;
  changeId: number;
}

export interface PullResponse {
  changes: SyncChange[];
  checkpoint: string;
  hasMore: boolean;
  syncWindowEnd: string;
}
