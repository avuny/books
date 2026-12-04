import { RoleErrorCode, type PermissionKey } from "@avuny/contracts"
import type {
  AssemblyReconciliationInvariantId,
  AssemblyReconciliationInvariantResult,
  AssemblyReconciliationResponse,
} from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import type { Result } from "@avuny/utils"
import type { AssemblyReconciliationRepository, InvariantRows } from "./reconciliation.repository.js"

type Denied = typeof RoleErrorCode.ROLE_PERMISSION_DENIED

export interface AssemblyReconciliationDeps {
  reconciliation: AssemblyReconciliationRepository
  permissions: {
    check(actor: { userId: string }, action: PermissionKey, scope: { resourceId: string; orgId: string }): Promise<boolean>
  }
  now?: () => Date
}

const TITLES: Record<AssemblyReconciliationInvariantId, string> = {
  I1: "Consumption value plus additional cost equals the output value",
  I2: "Consumptions match the consume movement, and the produce movement matches the output quantity",
  I3: "Cost layer allocations on the consume lines equal the consumption values (FIFO)",
  I4: "The additional cost journal is balanced and equals the additional cost, and exists only when there is one",
  I5: "A reversed order left every touched layer and the journal pair where they started",
  I6: "Stock on hand equals the movement ledger for the items and batches the orders touched",
}

const toResult = (id: AssemblyReconciliationInvariantId, r: InvariantRows): AssemblyReconciliationInvariantResult => ({
  id,
  title: TITLES[id],
  status: r.count === 0 ? "pass" : "fail",
  offenderCount: r.count,
  offenders: r.offenders,
  skippedCount: r.skipped,
})

/** Read only assembly reconciliation (SPEC section 10, AC15). Nothing here writes. */
export function createAssemblyReconciliation(deps: AssemblyReconciliationDeps) {
  const now = deps.now ?? (() => new Date())
  const can = (actorId: string, orgId: string) =>
    deps.permissions.check({ userId: actorId }, "read:assembly-order", { resourceId: orgId, orgId })
  const denied = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  /** Runs I1 to I6 for one organization. No permission check: callers decide who may run it. */
  async function reconcile(orgId: string): Promise<AssemblyReconciliationResponse> {
    const [i1, i2, i3, i4, i5, i6] = await Promise.all([
      deps.reconciliation.i1(orgId),
      deps.reconciliation.i2(orgId),
      deps.reconciliation.i3(orgId),
      deps.reconciliation.i4(orgId),
      deps.reconciliation.i5(orgId),
      deps.reconciliation.i6(orgId),
    ])
    const invariants = [toResult("I1", i1), toResult("I2", i2), toResult("I3", i3), toResult("I4", i4), toResult("I5", i5), toResult("I6", i6)]
    return {
      checkedAt: now().toISOString(),
      ok: invariants.every((i) => i.status === "pass"),
      invariants,
    }
  }

  return {
    reconcile,

    async reconciliation(actorId: string, orgId: string): Promise<Result<AssemblyReconciliationResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()
      return ok({ data: await reconcile(orgId) })
    },

    /**
     * The scheduled check (SPEC section 10): runs the reconciliation for every organization that has assembly
     * orders and returns the ones that fail, with the failing invariant ids. Read only: the caller (the cron
     * handler) decides where to report it.
     */
    async checkAllOrganizations(): Promise<{
      checked: number
      failing: { orgId: string; invariants: AssemblyReconciliationInvariantId[] }[]
    }> {
      const orgIds = await deps.reconciliation.organizationsWithAssemblyOrders()
      const failing: { orgId: string; invariants: AssemblyReconciliationInvariantId[] }[] = []
      for (const orgId of orgIds) {
        const result = await reconcile(orgId)
        if (!result.ok) {
          failing.push({ orgId, invariants: result.invariants.filter((i) => i.status === "fail").map((i) => i.id) })
        }
      }
      return { checked: orgIds.length, failing }
    },
  }
}

export type AssemblyReconciliation = ReturnType<typeof createAssemblyReconciliation>
