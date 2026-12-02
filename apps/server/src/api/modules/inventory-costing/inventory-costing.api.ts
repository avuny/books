import { RoleErrorCode, type ActivityLogAction, type PermissionKey } from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import type { Result } from "@avuny/utils"
import type { ConversionResult, InventoryCostingConversion, ReadinessReport } from "./inventory-costing.conversion.js"

/**
 * The permission and audit layer in front of the conversion and the readiness report (SPEC 7.2).
 * `convert:inventory-costing` is needed to convert, `read:inventory-costing` for the report.
 */
export interface InventoryCostingApiDeps {
  conversion: InventoryCostingConversion
  permissions: {
    check(actor: { userId: string }, action: PermissionKey, scope: { resourceId: string; orgId: string }): Promise<boolean>
  }
  activityLog: {
    record(entry: {
      orgId: string
      actorId: string
      action: ActivityLogAction
      resourceId: string
      metadata?: Record<string, unknown>
    }): Promise<unknown>
  }
}

export function createInventoryCostingApi(deps: InventoryCostingApiDeps) {
  const can = (actorId: string, action: PermissionKey, orgId: string, resourceId = orgId) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId, orgId })
  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  return {
    /** FIFO to weighted average for one item. A drift or other refusal comes back as `{ ok: false }` data, not an error result. */
    async convert(
      actorId: string,
      orgId: string,
      itemId: string
    ): Promise<Result<ConversionResult, typeof RoleErrorCode.ROLE_PERMISSION_DENIED>> {
      if (!(await can(actorId, "convert:inventory-costing", orgId, itemId))) return forbidden()
      const result = await deps.conversion.convertToWeightedAverage(actorId, orgId, itemId)
      if (result.ok && result.converted) {
        await deps.activityLog.record({
          orgId,
          actorId,
          action: "inventory_costing.converted",
          resourceId: itemId,
          metadata: { method: result.method, qty: result.qty, valueMinor: result.valueMinor },
        })
      }
      return ok({ data: result })
    },

    async readiness(actorId: string, orgId: string): Promise<Result<ReadinessReport, typeof RoleErrorCode.ROLE_PERMISSION_DENIED>> {
      if (!(await can(actorId, "read:inventory-costing", orgId))) return forbidden()
      return ok({ data: await deps.conversion.readinessReport(orgId) })
    },
  }
}

export type InventoryCostingApi = ReturnType<typeof createInventoryCostingApi>
