import { AssemblyOrderErrorCode, RoleErrorCode, type PermissionKey } from "@avuny/contracts"
import type {
  AssemblyAbsorptionAccount,
  AssemblyAbsorptionIncomplete,
  AssemblyAbsorptionQuery,
  AssemblyAbsorptionResponse,
  AssemblyComponentUsageQuery,
  AssemblyComponentUsageResponse,
  AssemblyCostBreakdownResponse,
  AssemblyOrdersSummaryQuery,
  AssemblyOrdersSummaryResponse,
  AssemblyReconciliationInvariantId,
  AssemblyReconciliationInvariantResult,
  AssemblyReconciliationResponse,
} from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import type { Result } from "@avuny/utils"
import type { AssemblyReconciliationRepository, InvariantRows } from "./reconciliation.repository.js"
import type { AssemblyReportsRepository } from "./reports.repository.js"

type Denied = typeof RoleErrorCode.ROLE_PERMISSION_DENIED
type ReportsFailure = Denied | typeof AssemblyOrderErrorCode.ASSEMBLY_ORDER_NOT_FOUND

export interface AssemblyReconciliationDeps {
  reconciliation: AssemblyReconciliationRepository
  reports: AssemblyReportsRepository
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

/** A quantity as text with 6 decimals to micro units, so a per-unit cost stays exact integer math. */
const toMicro = (qty: string): bigint => {
  const [whole, frac = ""] = qty.split(".")
  const padded = `${frac}000000`.slice(0, 6)
  return BigInt(whole || "0") * 1_000_000n + BigInt(padded || "0")
}

/**
 * Total cost per one base unit of output, in minor units with 6 decimals ("270.000000"), null when the output
 * quantity is zero. Integer math only: the division is done in micro-minor units and formatted back.
 */
const costPerUnit = (totalCostMinor: string, outputBaseQty: string): string | null => {
  const qty = toMicro(outputBaseQty)
  if (qty === 0n) return null
  const micro = (BigInt(totalCostMinor) * 1_000_000n * 1_000_000n) / qty
  const whole = micro / 1_000_000n
  const frac = micro % 1_000_000n
  return `${whole}.${frac.toString().padStart(6, "0")}`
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

    /** R1. Counts and total cost per status and per warehouse for a date range (SPEC section 10 item 1). */
    async ordersSummary(
      actorId: string,
      orgId: string,
      q: AssemblyOrdersSummaryQuery
    ): Promise<Result<AssemblyOrdersSummaryResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()
      const rows = await deps.reports.ordersSummary(orgId, q)
      const totalOrders = rows.reduce((n, r) => n + r.orders, 0)
      const totalCostMinor = rows.reduce((n, r) => n + BigInt(r.totalCostMinor), 0n)
      return ok({ data: { from: q.from ?? null, to: q.to ?? null, rows, totalOrders, totalCostMinor: totalCostMinor.toString() } })
    },

    /** R2. Cost breakdown of one order: materials by component, additional cost by type, cost per output unit. */
    async costBreakdown(actorId: string, orgId: string, orderId: string): Promise<Result<AssemblyCostBreakdownResponse, ReportsFailure>> {
      if (!(await can(actorId, orgId))) return denied()
      const header = await deps.reports.costBreakdownHeader(orgId, orderId)
      if (!header) {
        return fail({ error: AssemblyOrderErrorCode.ASSEMBLY_ORDER_NOT_FOUND, msg: "Assembly order not found" })
      }
      const [components, additionalCosts] = await Promise.all([
        deps.reports.costBreakdownComponents(orgId, orderId),
        deps.reports.costBreakdownCosts(orgId, orderId),
      ])
      return ok({
        data: {
          orderId: header.orderId,
          number: header.number,
          status: header.status as AssemblyCostBreakdownResponse["status"],
          currency: header.currency,
          materialCostMinor: header.materialCostMinor,
          additionalCostMinor: header.additionalCostMinor,
          totalCostMinor: header.totalCostMinor,
          outputBaseQty: header.outputBaseQty,
          costPerUnitMinor: costPerUnit(header.totalCostMinor, header.outputBaseQty),
          components,
          additionalCosts,
        },
      })
    },

    /** R3. Component usage by item and period with planned versus actual (yield variance). */
    async componentUsage(
      actorId: string,
      orgId: string,
      q: AssemblyComponentUsageQuery
    ): Promise<Result<AssemblyComponentUsageResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()
      const { rows, total } = await deps.reports.componentUsage(orgId, q)
      return ok({ data: { from: q.from ?? null, to: q.to ?? null, rows, total } })
    },

    /**
     * R5. Absorbed versus actual for one period (SPEC section 9). Read only: the close entry is not built here.
     * The absorption account comes from the mapping, actual cost is counted once per expense account, and a cost
     * type with no expense account is reported as incomplete rather than as a zero.
     */
    async absorption(
      actorId: string,
      orgId: string,
      q: AssemblyAbsorptionQuery
    ): Promise<Result<AssemblyAbsorptionResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()

      const [account, costTypes] = await Promise.all([
        deps.reports.absorptionAccount(orgId),
        deps.reports.absorptionCostTypes(orgId, q),
      ])
      const accountIds = [
        ...new Set(costTypes.map((c) => c.accountId).filter((id): id is string => id !== null)),
      ]
      const actuals = await deps.reports.absorptionActual(orgId, accountIds, q)

      const byAccount = new Map<string, AssemblyAbsorptionAccount>()
      const incomplete: AssemblyAbsorptionIncomplete[] = []
      for (const c of costTypes) {
        const line = { costTypeId: c.costTypeId, costTypeName: c.costTypeName, absorbedMinor: c.absorbedMinor }
        if (!c.accountId) {
          incomplete.push(line)
          continue
        }
        const group =
          byAccount.get(c.accountId) ??
          {
            accountId: c.accountId,
            accountCode: c.accountCode ?? "",
            accountName: c.accountName ?? "",
            actualMinor: actuals.get(c.accountId) ?? "0",
            costTypes: [],
          }
        group.costTypes.push(line)
        byAccount.set(c.accountId, group)
      }
      const accounts = [...byAccount.values()].sort((a, b) => a.accountCode.localeCompare(b.accountCode))
      const actualMinor = accounts.reduce((n, a) => n + BigInt(a.actualMinor), 0n)

      let absorbedMinor = "0"
      let accountMovementMinor: string | null = null
      let accountCheck: AssemblyAbsorptionResponse["accountCheck"] = "UNMAPPED"
      if (account) {
        absorbedMinor = await deps.reports.absorbedFromOrders(orgId, account.accountId, q)
        accountMovementMinor = await deps.reports.absorptionAccountMovement(orgId, account.accountId, q)
        accountCheck = BigInt(accountMovementMinor) === BigInt(absorbedMinor) ? "MATCH" : "MISMATCH"
      }

      const difference = actualMinor - BigInt(absorbedMinor)
      return ok({
        data: {
          from: q.from ?? null,
          to: q.to ?? null,
          absorbedAccount: account,
          absorbedMinor,
          actualMinor: actualMinor.toString(),
          // Complete means nothing is missing: an organization with no cost types has nothing to report,
          // which is not the same as an incomplete actual total.
          actualComplete: incomplete.length === 0,
          differenceMinor: difference.toString(),
          variance: difference > 0n ? "UNDER" : difference < 0n ? "OVER" : "NONE",
          accounts,
          incomplete,
          accountMovementMinor,
          accountCheck,
        },
      })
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
