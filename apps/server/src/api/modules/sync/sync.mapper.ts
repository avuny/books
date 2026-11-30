import type { SyncChange, SyncStatusResponse } from "@avuny/contracts/sync"
import type { SyncCapture, SyncChangeLog, SyncState } from "@avuny/db"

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
