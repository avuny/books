import { RoleErrorCode, type PermissionKey } from "@avuny/contracts"
import type {
  CostLedgerQuery,
  CostLedgerResponse,
  InventoryReconciliationResponse,
  LegacyReviewResponse,
  ReconciliationInvariantResult,
  ReconciliationInvariantId,
  ValuationQuery,
  ValuationReportResponse,
} from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import type { Result } from "@avuny/utils"
import type { InvariantRows, ReconciliationRepository } from "./reconciliation.repository.js"
import type { ReportsRepository } from "./reports.repository.js"

type Denied = typeof RoleErrorCode.ROLE_PERMISSION_DENIED

export interface InventoryCostingReportsDeps {
  reconciliation: ReconciliationRepository
  reports: ReportsRepository
  permissions: {
    check(actor: { userId: string }, action: PermissionKey, scope: { resourceId: string; orgId: string }): Promise<boolean>
  }
  now?: () => Date
}

const TITLES: Record<ReconciliationInvariantId, string> = {
  I1: "Stock quantity matches the cost records (pool or FIFO layers)",
  I2: "Pool quantity and value equal the sum of its entries",
  I3: "Entries are consistent: no negative value, running totals match, no gaps in seq",
  I4: "Every value-in movement line has a cost entry or layer",
  I5: "Journal on the Inventory account equals the value the engine took out or in",
  I6: "Reversed entries net to zero with their reversal",
  I7: "Inventory account balance equals total stock value",
}

const toResult = (id: ReconciliationInvariantId, r: InvariantRows): ReconciliationInvariantResult => ({
  id,
  title: TITLES[id],
  status: r.count === 0 ? "pass" : "fail",
  offenderCount: r.count,
  offenders: r.offenders,
  skippedCount: r.skipped,
})

/**
 * I7 as a pure rule (SPEC 9.2): the Inventory account balance equals the pool values plus the FIFO layer remaining values.
 * The difference is account minus stock value.
 */
export function ledgerInvariant(input: { account: bigint; pools: bigint; layers: bigint }): {
  result: InvariantRows
  ledger: InventoryReconciliationResponse["ledger"]
} {
  const stock = input.pools + input.layers
  const diff = input.account - stock
  return {
    result: {
      count: diff === 0n ? 0 : 1,
      skipped: 0,
      offenders:
        diff === 0n
          ? []
          : [
              {
                ref: "INVENTORY_ASSET",
                detail: { accountMinor: input.account.toString(), stockValueMinor: stock.toString(), differenceMinor: diff.toString() },
              },
            ],
    },
    ledger: {
      inventoryAccountMinor: input.account.toString(),
      poolValueMinor: input.pools.toString(),
      layerValueMinor: input.layers.toString(),
      differenceMinor: diff.toString(),
    },
  }
}

/** Read only reports and the reconciliation check (inventory-costing SPEC section 10, R44). */
export function createInventoryCostingReports(deps: InventoryCostingReportsDeps) {
  const now = deps.now ?? (() => new Date())
  const can = (actorId: string, orgId: string) =>
    deps.permissions.check({ userId: actorId }, "read:inventory-costing", { resourceId: orgId, orgId })
  const denied = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  /** Runs I1 to I7 for one organization. No permission check: callers decide who may run it. */
  async function reconcile(orgId: string): Promise<InventoryReconciliationResponse> {
    const [i1, i2, i3, i4, i5, i6, money] = await Promise.all([
      deps.reconciliation.i1(orgId),
      deps.reconciliation.i2(orgId),
      deps.reconciliation.i3(orgId),
      deps.reconciliation.i4(orgId),
      deps.reconciliation.i5(orgId),
      deps.reconciliation.i6(orgId),
      deps.reconciliation.ledgerAndStockValue(orgId),
    ])
    const i7 = ledgerInvariant(money)
    const invariants = [
      toResult("I1", i1),
      toResult("I2", i2),
      toResult("I3", i3),
      toResult("I4", i4),
      toResult("I5", i5),
      toResult("I6", i6),
      toResult("I7", i7.result),
    ]
    return {
      checkedAt: now().toISOString(),
      ok: invariants.every((i) => i.status === "pass"),
      invariants,
      ledger: i7.ledger,
    }
  }

  return {
    reconcile,

    async reconciliation(actorId: string, orgId: string): Promise<Result<InventoryReconciliationResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()
      return ok({ data: await reconcile(orgId) })
    },

    async valuation(actorId: string, orgId: string, q: ValuationQuery): Promise<Result<ValuationReportResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()
      const rows = await deps.reports.valuation(orgId, q)
      const total = rows.reduce((n, r) => n + BigInt(r.valueMinor), 0n)
      return ok({ data: { asOf: q.asOf ?? null, rows, totalValueMinor: total.toString() } })
    },

    async ledger(actorId: string, orgId: string, q: CostLedgerQuery): Promise<Result<CostLedgerResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()
      return ok({ data: await deps.reports.ledger(orgId, q) })
    },

    async legacyReview(actorId: string, orgId: string, limit: number, offset: number): Promise<Result<LegacyReviewResponse, Denied>> {
      if (!(await can(actorId, orgId))) return denied()
      return ok({ data: await deps.reports.legacyReview(orgId, limit, offset) })
    },

    /**
     * The scheduled check (R44): runs the reconciliation for every organization that has cost records and returns
     * the organizations that fail, with the failing invariant ids. The caller (a cron trigger, not wired in this
     * change) decides where to report it. Read only.
     */
    async checkAllOrganizations(): Promise<{ checked: number; failing: { orgId: string; invariants: ReconciliationInvariantId[] }[] }> {
      // Grouped per invariant across organizations (#1640): a constant eight queries however many
      // organizations exist, instead of ~1 + 8 x organizations subrequests in one Worker invocation.
      const [orgIds, byInvariant] = await Promise.all([
        deps.reconciliation.organizationsWithCostRecords(),
        deps.reconciliation.failingOrganizationsByInvariant(),
      ])
      const checked = new Set(orgIds)
      const invariantsByOrg = new Map<string, ReconciliationInvariantId[]>()
      for (const id of Object.keys(TITLES) as ReconciliationInvariantId[]) {
        for (const orgId of byInvariant[id]) {
          if (!checked.has(orgId)) continue
          const list = invariantsByOrg.get(orgId) ?? []
          list.push(id)
          invariantsByOrg.set(orgId, list)
        }
      }
      const failing = orgIds
        .filter((orgId) => invariantsByOrg.has(orgId))
        .map((orgId) => ({ orgId, invariants: invariantsByOrg.get(orgId)! }))
      return { checked: orgIds.length, failing }
    },
  }
}

export type InventoryCostingReports = ReturnType<typeof createInventoryCostingReports>
