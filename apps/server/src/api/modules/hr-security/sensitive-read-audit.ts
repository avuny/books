import type { ActivityLogAction, PermissionKey } from "@avuny/contracts"
import type { ActivityLog } from "../activity-log/index.js"

/** Where an unmasked sensitive disclosure happened (D-SEC-4). */
export type SensitiveReadSurface =
  | "detail"
  | "list"
  | "create"
  | "update"
  | "terminate"
  | "approve"
  | "review"
  | "record_outcome"
  | "export"

export interface SensitiveReadAuditInput {
  orgId: string
  actorId: string
  action: ActivityLogAction
  resourceId: string
  /** The `read_sensitive:<resource>` key the caller was checked against. */
  grant: PermissionKey
  surface: SensitiveReadSurface
}

/**
 * Sensitive-read audit (D-HR-21, D-SEC-1/2/3/4, #464) — the only place
 * the entry is built, so the metadata allowlist holds by construction:
 * exactly `{ grant, surface }`, never a sensitive value, a field
 * fragment, a name or a search input.
 *
 * The entry is written in `required` mode and awaited BEFORE the caller
 * discloses unmasked values. Returns true when the entry landed and the
 * caller may disclose; false when it failed and the caller must mask
 * the response instead (a write that already committed still stands —
 * no sensitive value is ever disclosed unaudited). Swallowing the error
 * here is deliberate: the activity-log service already logged the
 * failure, without metadata, in required mode; the boolean drives the
 * masked fallback so no service writes its own try/catch.
 */
export async function auditSensitiveRead(
  activityLog: ActivityLog,
  input: SensitiveReadAuditInput
): Promise<boolean> {
  try {
    await activityLog.log(
      {
        orgId: input.orgId,
        actorId: input.actorId,
        action: input.action,
        resourceId: input.resourceId,
        metadata: { grant: input.grant, surface: input.surface },
      },
      { required: true }
    )
    return true
  } catch {
    return false
  }
}
