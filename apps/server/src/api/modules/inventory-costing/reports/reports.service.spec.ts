import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { RECONCILIATION_INVARIANT_IDS } from "@avuny/contracts"
import { createInventoryCostingReports, ledgerInvariant } from "./reports.service.js"
import type { ReconciliationRepository } from "./reconciliation.repository.js"
import type { ReportsRepository } from "./reports.repository.js"

const clean = { count: 0, skipped: 0, offenders: [] as { ref: string; detail: Record<string, string | null> }[] }

const groupedOk = (over: Partial<Record<string, string[]>> = {}) =>
  Object.fromEntries(
    ["I1", "I2", "I3", "I4", "I5", "I6", "I7"].map((id) => [id, { status: "fulfilled", orgIds: over[id] ?? [] }])
  )

function fakeReconciliation(over: Partial<Record<"i1" | "i2" | "i3" | "i4" | "i5" | "i6", typeof clean>> = {}, money = { account: 1500n, pools: 1000n, layers: 500n, hasLedger: true }, orgs = ["org-1"]) {
  const r = (v: typeof clean | undefined) => async () => v ?? clean
  return {
    i1: r(over.i1),
    i2: r(over.i2),
    i3: r(over.i3),
    i4: r(over.i4),
    i5: r(over.i5),
    i6: r(over.i6),
    ledgerAndStockValue: async () => money,
    organizationsWithCostRecords: async () => orgs,
    failingOrganizationsByInvariant: async () => groupedOk(),
    skippedOrganizations: async () => [],
  } as unknown as ReconciliationRepository
}

const reportsRepo = {
  valuation: async () => [
    { itemId: "a", itemName: "A", method: "fifo" as const, warehouseId: "w", qty: "2.000000", valueMinor: "300" },
    { itemId: "b", itemName: "B", method: "weighted_average" as const, warehouseId: null, qty: "1.000000", valueMinor: "700" },
  ],
  ledger: async () => ({ items: [], total: 0 }),
  legacyReview: async () => ({ items: [], total: 0 }),
} as unknown as ReportsRepository

const service = (rec: ReconciliationRepository, allowed = true) =>
  createInventoryCostingReports({
    reconciliation: rec,
    reports: reportsRepo,
    permissions: { check: async () => allowed },
    now: () => new Date("2026-12-01T10:00:00.000Z"),
  })

describe("ledgerInvariant (I7, SPEC 9.2)", () => {
  it("passes when the Inventory account equals pools plus FIFO layers", () => {
    const r = ledgerInvariant({ account: 1500n, pools: 1000n, layers: 500n, hasLedger: true })
    expect(r.result.count).toBe(0)
    expect(r.ledger).toEqual({ inventoryAccountMinor: "1500", poolValueMinor: "1000", layerValueMinor: "500", differenceMinor: "0" })
  })
  it("fails with the signed difference (account minus stock value)", () => {
    const over = ledgerInvariant({ account: 1600n, pools: 1000n, layers: 500n, hasLedger: true })
    expect(over.result.count).toBe(1)
    expect(over.result.offenders[0]!.detail.differenceMinor).toBe("100")
    expect(ledgerInvariant({ account: 0n, pools: 1000n, layers: 0n, hasLedger: true }).ledger.differenceMinor).toBe("-1000")
  })
  it("skips, counted, for an organization that keeps no ledger (#1900), keeping the difference visible", () => {
    const r = ledgerInvariant({ account: 0n, pools: 0n, layers: 1000n, hasLedger: false })
    expect(r.result).toEqual({ count: 0, skipped: 1, offenders: [] })
    expect(r.ledger).toEqual({ inventoryAccountMinor: "0", poolValueMinor: "0", layerValueMinor: "1000", differenceMinor: "-1000" })
  })
  it("a no-ledger organization with no stock value passes without a skip", () => {
    expect(ledgerInvariant({ account: 0n, pools: 0n, layers: 0n, hasLedger: false }).result).toEqual({
      count: 0,
      skipped: 0,
      offenders: [],
    })
  })
})

describe("inventory costing reports service", () => {
  it("reports every invariant and ok when all pass", async () => {
    const res = await service(fakeReconciliation()).reconciliation("u", "org-1")
    expect(res.success && res.data.ok).toBe(true)
    expect(res.success && res.data.invariants.map((i) => i.id)).toEqual([...RECONCILIATION_INVARIANT_IDS])
    expect(res.success && res.data.checkedAt).toBe("2026-12-01T10:00:00.000Z")
  })

  it("is not ok when one invariant has offenders, and names it", async () => {
    const bad = { count: 3, skipped: 0, offenders: [{ ref: "pool-1", detail: { poolQty: "5.000000" } }] }
    const res = await service(fakeReconciliation({ i2: bad })).reconciliation("u", "org-1")
    expect(res.success && res.data.ok).toBe(false)
    const i2 = res.success ? res.data.invariants.find((i) => i.id === "I2")! : undefined
    expect(i2).toMatchObject({ status: "fail", offenderCount: 3 })
    expect(res.success && res.data.invariants.filter((i) => i.status === "fail").map((i) => i.id)).toEqual(["I2"])
  })

  it("an unbalanced ledger fails I7 only", async () => {
    const res = await service(fakeReconciliation({}, { account: 1n, pools: 1000n, layers: 0n, hasLedger: true })).reconciliation("u", "org-1")
    expect(res.success && res.data.invariants.filter((i) => i.status === "fail").map((i) => i.id)).toEqual(["I7"])
  })

  it("refuses everything without read:inventory-costing", async () => {
    const s = service(fakeReconciliation(), false)
    for (const res of [
      await s.reconciliation("u", "org-1"),
      await s.valuation("u", "org-1", {}),
      await s.ledger("u", "org-1", { limit: 50, offset: 0 }),
      await s.legacyReview("u", "org-1", 50, 0),
    ]) {
      expect(res).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
    }
  })

  it("valuation totals the rows with exact integer math", async () => {
    const res = await service(fakeReconciliation()).valuation("u", "org-1", { asOf: "2026-11-30" })
    expect(res.success && res.data).toMatchObject({ asOf: "2026-11-30", totalValueMinor: "1000" })
  })

  it("the scheduled check lists failing organizations with their invariant ids", async () => {
    const rec = fakeReconciliation({}, { account: 1500n, pools: 1000n, layers: 500n, hasLedger: true }, ["org-1", "org-2"])
    const grouped = {
      ...rec,
      failingOrganizationsByInvariant: async () =>
        groupedOk({ I2: ["org-2"], I3: ["org-2", "org-without-cost-records"], I7: ["org-1"] }),
    } as unknown as ReconciliationRepository
    const out = await service(grouped).checkAllOrganizations()
    // Organizations without cost records are not checked, however the grouped queries flag them.
    expect(out).toEqual({
      state: "all-checked",
      checked: 2,
      remaining: 0,
      failing: [
        { orgId: "org-1", invariants: ["I7"] },
        { orgId: "org-2", invariants: ["I2", "I3"] },
      ],
      failedInvariants: [],
      skipped: [],
    })
  })

  it("the scheduled check costs a constant number of queries however many organizations exist (#1640)", async () => {
    const orgs = Array.from({ length: 200 }, (_, n) => `org-${n}`)
    let orgListCalls = 0
    let groupedCalls = 0
    let perOrgCalls = 0
    let skipCalls = 0
    const perOrg = async () => {
      perOrgCalls += 1
      return clean
    }
    const rec = {
      i1: perOrg,
      i2: perOrg,
      i3: perOrg,
      i4: perOrg,
      i5: perOrg,
      i6: perOrg,
      ledgerAndStockValue: async () => {
        perOrgCalls += 1
        return { account: 0n, pools: 0n, layers: 0n }
      },
      organizationsWithCostRecords: async () => {
        orgListCalls += 1
        return orgs
      },
      failingOrganizationsByInvariant: async () => {
        groupedCalls += 1
        return groupedOk({ I3: ["org-199"] })
      },
      skippedOrganizations: async () => {
        skipCalls += 1
        return []
      },
    } as unknown as ReconciliationRepository
    const out = await service(rec).checkAllOrganizations()
    expect(out).toEqual({
      state: "all-checked",
      checked: 200,
      remaining: 0,
      failing: [{ orgId: "org-199", invariants: ["I3"] }],
      failedInvariants: [],
      skipped: [],
    })
    // One organization-list query plus one grouped call (seven invariant queries inside it): eight
    // subrequests total at 200 organizations, the same as at two. No per-organization fan-out.
    expect(orgListCalls).toBe(1)
    expect(groupedCalls).toBe(1)
    // The skip list is one more constant query (#1918), not a per-organization fan-out.
    expect(skipCalls).toBe(1)
    expect(perOrgCalls).toBe(0)
  })

  it("one failed invariant query is partial: checked and remaining both stated, findings kept (#1640)", async () => {
    const rec = fakeReconciliation({}, { account: 1500n, pools: 1000n, layers: 500n, hasLedger: true }, ["org-1", "org-2", "org-3"])
    const grouped = {
      ...rec,
      failingOrganizationsByInvariant: async () => ({
        ...groupedOk({ I2: ["org-2"] }),
        I5: { status: "rejected", reason: "Too many subrequests by single Worker invocation." },
      }),
    } as unknown as ReconciliationRepository
    const out = await service(grouped).checkAllOrganizations()
    // No organization is fully checked while I5 did not run, so remaining is the whole eligible set;
    // the I2 finding from an invariant that did run is still reported.
    expect(out).toEqual({
      state: "partial",
      checked: 0,
      remaining: 3,
      failing: [{ orgId: "org-2", invariants: ["I2"] }],
      failedInvariants: [{ id: "I5", reason: "Too many subrequests by single Worker invocation." }],
      skipped: [],
      reason: "I5: Too many subrequests by single Worker invocation.",
    })
  })

  it("every invariant query failing is failed with the reason, not partial (#1640)", async () => {
    const rec = fakeReconciliation({}, { account: 1500n, pools: 1000n, layers: 500n, hasLedger: true }, ["org-1", "org-2"])
    const grouped = {
      ...rec,
      failingOrganizationsByInvariant: async () =>
        Object.fromEntries(
          ["I1", "I2", "I3", "I4", "I5", "I6", "I7"].map((id) => [id, { status: "rejected", reason: "database unavailable" }])
        ),
    } as unknown as ReconciliationRepository
    const out = await service(grouped).checkAllOrganizations()
    expect(out.state).toBe("failed")
    expect(out.checked).toBe(0)
    expect(out.remaining).toBe(2)
    expect(out.failedInvariants).toHaveLength(7)
    expect(out.reason).toContain("I1: database unavailable")
  })

  it("failing to enumerate eligible organizations is failed with remaining unknown (#1640)", async () => {
    const rec = {
      ...fakeReconciliation(),
      organizationsWithCostRecords: async () => {
        throw new Error("Too many subrequests by single Worker invocation.")
      },
    } as unknown as ReconciliationRepository
    const out = await service(rec).checkAllOrganizations()
    expect(out).toEqual({
      state: "failed",
      checked: 0,
      remaining: null,
      failing: [],
      failedInvariants: [],
      skipped: [],
      reason: "Too many subrequests by single Worker invocation.",
    })
  })

  it("states the organizations it skipped, and why, instead of leaving them out (#1918)", async () => {
    const rec = fakeReconciliation({}, { account: 1500n, pools: 1000n, layers: 500n, hasLedger: true }, ["org-1", "org-2"])
    const withSkips = {
      ...rec,
      // org-2 has stock value and no journal history, so I7 never compared it; org-outside has no cost
      // records at all and must not appear, because it was never in the eligible set.
      skippedOrganizations: async () => [
        { orgId: "org-2", invariant: "I7" as const, reason: "no journal entries in the organization's history" },
        { orgId: "org-outside", invariant: "I7" as const, reason: "no journal entries in the organization's history" },
      ],
    } as unknown as ReconciliationRepository
    const out = await service(withSkips).checkAllOrganizations()
    expect(out.state).toBe("all-checked")
    expect(out.skipped).toEqual([
      { orgId: "org-2", invariant: "I7", reason: "no journal entries in the organization's history" },
    ])
    expect(out.skippedUnavailable).toBeUndefined()
  })

  it("says the skip list was unavailable rather than implying nothing was skipped (#1918)", async () => {
    const rec = fakeReconciliation({}, { account: 1500n, pools: 1000n, layers: 500n, hasLedger: true }, ["org-1"])
    const noSkips = {
      ...rec,
      skippedOrganizations: async () => {
        throw new Error("database unavailable")
      },
    } as unknown as ReconciliationRepository
    const out = await service(noSkips).checkAllOrganizations()
    expect(out.skipped).toEqual([])
    expect(out.skippedUnavailable).toBe("database unavailable")
    // The invariant verdicts themselves still ran, so the state is not failed on that account.
    expect(out.state).toBe("all-checked")
  })
})

/** I8: costing code never reads the item default `cost_price` (SPEC R2, invariant I8). Static check over the module sources. */
describe("I8: no cost_price read in costing code", () => {
  const root = join(__dirname, "..")
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n)
      return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") && !/\.(spec|test|int\.test)\.ts$/.test(p) ? [p] : []
    })

  it("finds the costing sources and none mentions cost_price or costPrice", () => {
    const sources = files(root)
    expect(sources.length).toBeGreaterThan(5)
    const offenders = sources.filter((f) => /cost_price|costPrice/.test(readFileSync(f, "utf8")))
    expect(offenders).toEqual([])
  })
})
