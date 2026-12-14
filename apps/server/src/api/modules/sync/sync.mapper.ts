import type {
  SyncAttachmentDto,
  SyncCaptureDto,
  SyncChange,
  SyncStatusResponse,
} from "@avuny/contracts/sync"
import type {
  SyncAttachment,
  SyncCapture,
  SyncChangeLog,
  SyncState,
} from "@avuny/db"

export function toSyncCaptureDto(capture: SyncCapture): SyncCaptureDto {
  return {
    id: capture.id,
    orgId: capture.orgId,
    entity: capture.entity as SyncCaptureDto["entity"],
    entityId: capture.entityId,
    status: capture.status as SyncCaptureDto["status"],
    payload: (capture.payload ?? {}) as Record<string, unknown>,
    expiresAt: capture.expiresAt ? capture.expiresAt.toISOString() : null,
    postedDocumentId: capture.postedDocumentId ?? null,
    promotionErrorCode: capture.promotionErrorCode ?? null,
    promotionLeaseExpiresAt: capture.promotionLeaseExpiresAt
      ? capture.promotionLeaseExpiresAt.toISOString()
      : null,
    createdAt: capture.createdAt.toISOString(),
    updatedAt: capture.updatedAt.toISOString(),
  }
}

export function toSyncChangeDto(row: SyncChangeLog): SyncChange {
  return {
    entity: row.entity as SyncChange["entity"],
    id: row.entityId,
    op: row.op as SyncChange["op"],
    data: (row.payload ?? {}) as Record<string, unknown>,
    version: row.version,
    changeId: row.changeId,
  }
}

export function toSyncCaptureStatus(capture: SyncCapture): string {
  return capture.status
}

export function toSyncStatusDto(
  state: SyncState | null,
  input: { orgId: string; deviceId: string; pendingCount: number; schemaVersion: number }
): SyncStatusResponse {
  return {
    deviceId: input.deviceId,
    tenantId: input.orgId,
    lastCheckpoint: state?.lastCheckpoint ?? null,
    lastSyncAt: state?.lastSyncAt ? state.lastSyncAt.toISOString() : null,
    pendingCount: input.pendingCount,
    schemaVersion: input.schemaVersion,
    serverTime: new Date().toISOString(),
  }
}

export function toSyncAttachmentDto(row: SyncAttachment): SyncAttachmentDto {
  return {
    id: row.id,
    orgId: row.orgId,
    key: row.key,
    fileName: row.fileName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    status: row.status as SyncAttachmentDto["status"],
    parentEntity: (row.parentEntity ?? null) as SyncAttachmentDto["parentEntity"],
    parentEntityId: row.parentEntityId ?? null,
    expiresAt: row.expiresAt.toISOString(),
    confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
