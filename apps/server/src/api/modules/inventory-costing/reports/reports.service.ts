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

/**
 * The scheduled check's result (#1640): exactly one of three states, always stated. `checked`
 * counts organizations checked on every invariant and `remaining` the eligible organizations
 * not fully checked, so a partial run can never read as complete. `remaining` is null only
 * when the eligible set itself could not be enumerated. `failing` lists invariant findings
 * among the invariants that did run; it is not the run state.
 */
export type CostingCheckResult = {
  state: "all-checked" | "partial" | "failed"
  checked: number
  remaining: number | null
  failing: { orgId: string; invariants: ReconciliationInvariantId[] }[]
  failedInvariants: { id: ReconciliationInvariantId; reason: string }[]
  /**
   * Organizations that were in the eligible set but out of scope for an invariant, each with the reason
   * (#1918). Always present, empty when nothing was skipped, so a run can never leave a reader guessing
   * whether an absent organization was clean or never compared.
   */
  skipped: { orgId: string; invariant: ReconciliationInvariantId; reason: string }[]
  /** Set when the skip list itself could not be read: the run then says so instead of implying none. */
  skippedUnavailable?: string
  reason?: string
}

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
 *
 * Scope (#1900): an organization with no journal entries in its entire history keeps no ledger, so
 * there is no Inventory account balance to compare stock value against and I7 does not apply. The
 * check is skipped and counted (`skipped: 1`, the I4 legacy-skip shape), never silently passed, and
 * the ledger detail still states the account, stock value and signed difference so the unjournalled
 * stock value stays visible. Scope is read from the data, not the accounting module switch: the
 * switch gates screens only and manual journals keep posting with it off (#1151), so an organization
 * that once kept a ledger still fails I7 on a real imbalance after switching accounting off.
 */
export function ledgerInvariant(input: { account: bigint; pools: bigint; layers: bigint; hasLedger: boolean }): {
  result: InvariantRows
  ledger: InventoryReconciliationResponse["ledger"]
} {
  const stock = input.pools + input.layers
  const diff = input.account - stock
  const outOfScope = !input.hasLedger && diff !== 0n
  return {
    result: {
      count: diff === 0n || outOfScope ? 0 : 1,
      skipped: outOfScope ? 1 : 0,
      offenders:
        diff === 0n || outOfScope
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
     * The scheduled check (R44): runs the reconciliation for every organization that has cost records and
     * states the outcome in exactly one of three states (#1640) — all-checked, partial with checked and
     * remaining, or failed with the reason — plus the organizations failing an invariant that did run.
     * Read only.
     */
    async checkAllOrganizations(): Promise<CostingCheckResult> {
      // Grouped per invariant across organizations (#1640): a constant eight queries however many
      // organizations exist, instead of ~1 + 8 x organizations subrequests in one Worker invocation.
      // Both branches settle independently so one failure states a result instead of losing the pass.
      const [orgs, grouped, skips] = await Promise.allSettled([
        deps.reconciliation.organizationsWithCostRecords(),
        deps.reconciliation.failingOrganizationsByInvariant(),
        deps.reconciliation.skippedOrganizations(),
      ])
      const reasonOf = (r: PromiseRejectedResult) => (r.reason instanceof Error ? r.reason.message : String(r.reason))
      if (orgs.status === "rejected") {
        // The eligible set is unknown, so remaining cannot be stated as a number.
        return {
          state: "failed",
          checked: 0,
          remaining: null,
          failing: [],
          failedInvariants: [],
          skipped: [],
          ...(skips.status === "rejected" ? { skippedUnavailable: reasonOf(skips) } : {}),
          reason: reasonOf(orgs),
        }
      }
      const orgIds = orgs.value
      if (grouped.status === "rejected") {
        return {
          state: "failed",
          checked: 0,
          remaining: orgIds.length,
          failing: [],
          failedInvariants: [],
          skipped: [],
          ...(skips.status === "rejected" ? { skippedUnavailable: reasonOf(skips) } : {}),
          reason: reasonOf(grouped),
        }
      }
      const eligible = new Set(orgIds)
      const skipped = skips.status === "fulfilled" ? skips.value.filter((s) => eligible.has(s.orgId)) : []
      const skippedUnavailable = skips.status === "rejected" ? { skippedUnavailable: reasonOf(skips) } : {}
      const invariantsByOrg = new Map<string, ReconciliationInvariantId[]>()
      const failedInvariants: CostingCheckResult["failedInvariants"] = []
      for (const id of Object.keys(TITLES) as ReconciliationInvariantId[]) {
        const result = grouped.value[id]
        if (result.status === "rejected") {
          failedInvariants.push({ id, reason: result.reason })
          continue
        }
        for (const orgId of result.orgIds) {
          if (!eligible.has(orgId)) continue
          const list = invariantsByOrg.get(orgId) ?? []
          list.push(id)
          invariantsByOrg.set(orgId, list)
        }
      }
      const failing = orgIds
        .filter((orgId) => invariantsByOrg.has(orgId))
        .map((orgId) => ({ orgId, invariants: invariantsByOrg.get(orgId)! }))
      if (failedInvariants.length === 0) {
        return { state: "all-checked", checked: orgIds.length, remaining: 0, failing, failedInvariants, skipped, ...skippedUnavailable }
      }
      // A failed invariant query leaves every eligible organization not fully checked, however many
      // invariants did run: checked stays 0 and remaining states the whole eligible set, with the
      // findings from the invariants that ran kept in `failing`. Nothing checked at all — every
      // invariant failed, or none was eligible — is failed, not partial.
      const reason = failedInvariants.map((f) => `${f.id}: ${f.reason}`).join("; ")
      if (failedInvariants.length === Object.keys(TITLES).length || orgIds.length === 0) {
        return { state: "failed", checked: 0, remaining: orgIds.length, failing, failedInvariants, skipped, ...skippedUnavailable, reason }
      }
      return { state: "partial", checked: 0, remaining: orgIds.length, failing, failedInvariants, skipped, ...skippedUnavailable, reason }
    },
  }
}

export type InventoryCostingReports = ReturnType<typeof createInventoryCostingReports>
