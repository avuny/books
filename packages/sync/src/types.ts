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
  /**
   * The server's record for this mutation. For creates the server id
   * differs from the client UUIDv7 — the phone must remap it.
   * For captures, `status` is the capture status (CAPTURED, …).
   */
  serverEntity?: {
    entity: string;
    id: string;
    clientEntityId?: string;
    status?: string;
    number?: string;
  };
  reason?: string;
  reasonCode?: string;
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

/** Server-side capture lifecycle (Phase 1 + Phase 3). CAPTURED is pending, never posted. PROMOTING means a promote holds the 15-minute lease right now. */
export type SyncCaptureStatus = 'CAPTURED' | 'PROMOTING' | 'PROMOTED' | 'FAILED' | 'EXPIRED' | 'VOIDED';

export interface PendingPaymentCapture {
  /** Client uuid of the payment capture. */
  id: string;
  /** When the payment was captured on the phone (ISO datetime). */
  capturedAt: string;
  /** capturedAt + 72h (ISO datetime). After this the capture is expired, never posted. */
  expiresAt: string;
  amountMinor: string;
  currency?: string;
}

/** Phase 2 — promotion outcome for one capture (POST /sync/captures/:id/promote). */
export interface PromotionResult {
  captureId: string;
  entity: string;
  status: SyncCaptureStatus;
  /** The posted domain document (invoice / payment / stock movement). Null when promotion failed. */
  postedDocumentId: string | null;
  postedNumber: string | null;
  reason?: string;
  reasonCode?: string;
}

/** UI status for a capture: pending (CAPTURED) → promoting (PROMOTING — a promote holds the lease) → posted (PROMOTED) / failed (FAILED, with reason) / expired. */
export type PromotionUiStatus = 'pending' | 'promoting' | 'posted' | 'failed' | 'expired' | 'voided';

export function promotionUiStatus(status: SyncCaptureStatus): PromotionUiStatus {
  switch (status) {
    case 'CAPTURED':
      return 'pending';
    case 'PROMOTING':
      return 'promoting';
    case 'PROMOTED':
      return 'posted';
    case 'FAILED':
      return 'failed';
    case 'EXPIRED':
      return 'expired';
    case 'VOIDED':
      return 'voided';
  }
}

/** Phase 2 — full snapshot page (GET /sync/bootstrap). */
export interface BootstrapResponse {
  changes: SyncChange[];
  checkpoint: string;
  hasMore: boolean;
  counts: Record<string, number>;
  pendingCount: number;
  schemaVersion: number;
  serverTime: string;
}

/** Phase 2 — version conflict (GET /sync/conflicts/:mutationId). */
export interface SyncConflict {
  mutationId: string;
  entity: string;
  entityId: string;
  baseVersion: number | null;
  serverVersion: number;
  serverData: Record<string, unknown>;
  clientPatch?: Record<string, unknown>;
  changedFields: string[];
  reasonCode: string;
  reason: string;
  status: 'open' | 'resolved';
}

export type ConflictResolution = 'keepMine' | 'keepTheirs' | 'merge';

export interface ResolveConflictResponse {
  mutationId: string;
  resolutionId: string;
  resolution: ConflictResolution;
  status: 'resolved' | 'duplicate';
  result?: MutationResult;
}

/** Phase 2 — presigned attachment upload (POST /sync/attachments/presign). Phase 3 adds `attachmentId`: the persisted sync_attachments row (confirm looks it up by `key`). */
export interface PresignAttachmentResponse {
  uploadUrl: string;
  key: string;
  expiresAt: string;
  maxBytes: number;
  attachmentId?: string;
}

/** Phase 3 — one persisted server attachment row (GET /sync/health surfaces the unconfirmed ones). */
export interface SyncAttachmentDto {
  id: string;
  orgId: string;
  key: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  status: 'PRESIGNED' | 'CONFIRMED' | 'EXPIRED' | 'FAILED';
  parentEntity: string | null;
  parentEntityId: string | null;
  expiresAt: string;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Phase 3 — confirm outcome (POST /sync/attachments/{key}/confirm). */
export interface ConfirmAttachmentResponse {
  attachment: SyncAttachmentDto;
}

/** Phase 3 — recover outcome (POST /sync/captures/:captureId/recover). A live lease is refused with 409, not this shape. */
export interface RecoverCaptureResponse {
  captureId: string;
  entity: string;
  status: SyncCaptureStatus;
  reason?: string;
  reasonCode?: string;
}

/** Phase 3 — one reconciliation finding. `drift` needs a human; nothing is auto-corrected. */
export interface ReconciliationFinding {
  code: string;
  severity: 'info' | 'warning' | 'drift';
  message: string;
  captureId?: string;
  entity?: string;
}

export interface ReconciliationRun {
  id: string;
  orgId: string;
  status: 'running' | 'succeeded' | 'failed' | 'drift';
  findings: ReconciliationFinding[];
  counts: Record<string, number>;
  startedAt: string;
  finishedAt: string | null;
}

/** Phase 3 — sync health (GET /sync/health). */
export interface SyncHealthResponse {
  tenantId: string;
  serverTime: string;
  capturesByStatus: Record<string, number>;
  /** Captures stuck PROMOTING past their lease (recoverable via POST /sync/captures/:id/recover). */
  stalePromotingCount: number;
  /** Server-side captures still awaiting promotion. */
  pendingCount: number;
  failedCount: number;
  /** Attachments presigned but never confirmed (orphaned uploads). */
  unconfirmedAttachmentCount: number;
  lastSyncPerDevice: {
    deviceId: string;
    userId: string;
    lastCheckpoint: string | null;
    lastSyncAt: string | null;
  }[];
  lastReconciliation: ReconciliationRun | null;
  /** Hash-chained audit log: entries verified, and whether the chain is intact. */
  auditChainEntries: number;
  auditChainOk: boolean;
}

/** Phase 3 — PowerSync token (GET /sync/powersync/token). */
export interface PowerSyncTokenResponse {
  token: string;
  expiresAt: string;
  /** PowerSync endpoint to connect to (null when unset — the app's own config applies). */
  endpoint: string | null;
  streams: string[];
}

/** Which inbound engine owns the local store. */
export type SyncEngineName = 'powersync' | 'checkpoint';

/** Phase 3 — PowerSync connect outcome (never throws on not-configured). */
export type PowerSyncConnectResult =
  | { connected: true; streams: string[] }
  | { connected: false; reason: 'not-configured' | 'no-endpoint' };
