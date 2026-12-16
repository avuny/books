import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { RECONCILIATION_INVARIANT_IDS } from "@avuny/contracts"
import { createInventoryCostingReports, ledgerInvariant } from "./reports.service.js"
import type { ReconciliationRepository } from "./reconciliation.repository.js"
import type { ReportsRepository } from "./reports.repository.js"

const clean = { count: 0, skipped: 0, offenders: [] as { ref: string; detail: Record<string, string | null> }[] }

function fakeReconciliation(over: Partial<Record<"i1" | "i2" | "i3" | "i4" | "i5" | "i6", typeof clean>> = {}, money = { account: 1500n, pools: 1000n, layers: 500n }, orgs = ["org-1"]) {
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
    failingOrganizationsByInvariant: async () => ({ I1: [], I2: [], I3: [], I4: [], I5: [], I6: [], I7: [] }),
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
    const r = ledgerInvariant({ account: 1500n, pools: 1000n, layers: 500n })
    expect(r.result.count).toBe(0)
    expect(r.ledger).toEqual({ inventoryAccountMinor: "1500", poolValueMinor: "1000", layerValueMinor: "500", differenceMinor: "0" })
  })
  it("fails with the signed difference (account minus stock value)", () => {
    const over = ledgerInvariant({ account: 1600n, pools: 1000n, layers: 500n })
    expect(over.result.count).toBe(1)
    expect(over.result.offenders[0]!.detail.differenceMinor).toBe("100")
    expect(ledgerInvariant({ account: 0n, pools: 1000n, layers: 0n }).ledger.differenceMinor).toBe("-1000")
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
    const res = await service(fakeReconciliation({}, { account: 1n, pools: 1000n, layers: 0n })).reconciliation("u", "org-1")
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
    const rec = fakeReconciliation({}, { account: 1500n, pools: 1000n, layers: 500n }, ["org-1", "org-2"])
    const grouped = {
      ...rec,
      failingOrganizationsByInvariant: async () => ({
        I1: [],
        I2: ["org-2"],
        I3: ["org-2", "org-without-cost-records"],
        I4: [],
        I5: [],
        I6: [],
        I7: ["org-1"],
      }),
    } as unknown as ReconciliationRepository
    const out = await service(grouped).checkAllOrganizations()
    // Organizations without cost records are not checked, however the grouped queries flag them.
    expect(out).toEqual({
      checked: 2,
      failing: [
        { orgId: "org-1", invariants: ["I7"] },
        { orgId: "org-2", invariants: ["I2", "I3"] },
      ],
    })
  })

  it("the scheduled check costs a constant number of queries however many organizations exist (#1640)", async () => {
    const orgs = Array.from({ length: 200 }, (_, n) => `org-${n}`)
    let orgListCalls = 0
    let groupedCalls = 0
    let perOrgCalls = 0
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
        return { I1: [], I2: [], I3: ["org-199"], I4: [], I5: [], I6: [], I7: [] }
      },
    } as unknown as ReconciliationRepository
    const out = await service(rec).checkAllOrganizations()
    expect(out).toEqual({ checked: 200, failing: [{ orgId: "org-199", invariants: ["I3"] }] })
    // One organization-list query plus one grouped call (seven invariant queries inside it): eight
    // subrequests total at 200 organizations, the same as at two. No per-organization fan-out.
    expect(orgListCalls).toBe(1)
    expect(groupedCalls).toBe(1)
    expect(perOrgCalls).toBe(0)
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
