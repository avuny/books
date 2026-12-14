import { describe, expect, it } from "vitest"
import { ASSEMBLY_RECONCILIATION_INVARIANT_IDS } from "@avuny/contracts"
import { createAssemblyReconciliation } from "./reports.service.js"
import type { AssemblyReconciliationRepository } from "./reconciliation.repository.js"
import type { AssemblyReportsRepository } from "./reports.repository.js"

const clean = { count: 0, skipped: 0, offenders: [] as { ref: string; detail: Record<string, string | null> }[] }
const bad = {
  count: 3,
  skipped: 0,
  offenders: [{ ref: "order-1", detail: { orderNumber: "ASM-1", consumptionValue: "2200", outputValue: "2000" } }],
}

function fakeReconciliation(over: Partial<Record<"i1" | "i2" | "i3" | "i4" | "i5" | "i6", typeof clean>> = {}) {
  const r = (v: typeof clean | undefined) => async () => v ?? clean
  return {
    i1: r(over.i1),
    i2: r(over.i2),
    i3: r(over.i3),
    i4: r(over.i4),
    i5: r(over.i5),
    i6: r(over.i6),
  } as unknown as AssemblyReconciliationRepository
}

const emptyReports = {
  ordersSummary: async () => [],
  costBreakdownHeader: async () => null,
  costBreakdownComponents: async () => [],
  costBreakdownCosts: async () => [],
  componentUsage: async () => ({ rows: [], total: 0 }),
} as unknown as AssemblyReportsRepository

const absorptionReports = (
  over: Partial<{
    account: { accountId: string; accountCode: string; accountName: string } | null
    costTypes: {
      costTypeId: string
      costTypeName: string | null
      accountId: string | null
      accountCode: string | null
      accountName: string | null
      absorbedMinor: string
    }[]
    absorbed: string
    movement: string
    actuals: Record<string, string>
  }> = {}
) =>
  ({
    ordersSummary: async () => [],
    costBreakdownHeader: async () => null,
    costBreakdownComponents: async () => [],
    costBreakdownCosts: async () => [],
    componentUsage: async () => ({ rows: [], total: 0 }),
    absorptionAccount: async () => over.account ?? null,
    absorbedFromOrders: async () => over.absorbed ?? "0",
    absorptionAccountMovement: async () => over.movement ?? "0",
    absorptionCostTypes: async () => over.costTypes ?? [],
    absorptionActual: async () => new Map(Object.entries(over.actuals ?? {})),
  }) as unknown as AssemblyReportsRepository

const account = { accountId: "acc-5600", accountCode: "5600", accountName: "Manufacturing Cost Absorbed" }
const laborType = {
  costTypeId: "type-labor",
  costTypeName: "Labor",
  accountId: "acc-wages",
  accountCode: "6100",
  accountName: "Wages",
  absorbedMinor: "5000",
}
const machineType = {
  costTypeId: "type-machine",
  costTypeName: "Machine time",
  accountId: "acc-wages",
  accountCode: "6100",
  accountName: "Wages",
  absorbedMinor: "2500",
}
const overheadType = {
  costTypeId: "type-overhead",
  costTypeName: "Overhead",
  accountId: null,
  accountCode: null,
  accountName: null,
  absorbedMinor: "1000",
}

const service = (rec: AssemblyReconciliationRepository, allowed = true, reports: AssemblyReportsRepository = emptyReports) =>
  createAssemblyReconciliation({
    reconciliation: rec,
    reports,
    permissions: { check: async () => allowed },
    now: () => new Date("2026-12-04T09:00:00.000Z"),
  })

describe("assembly absorption report", () => {
  const run = (reports: AssemblyReportsRepository, allowed = true) =>
    service(fakeReconciliation(), allowed, reports).absorption("u", "org-1", { from: "2026-11-01", to: "2026-11-30" })

  it("counts the actual cost of one expense account once, however many cost types point at it", async () => {
    const res = await run(
      absorptionReports({
        account,
        costTypes: [laborType, machineType],
        absorbed: "7500",
        movement: "7500",
        actuals: { "acc-wages": "8000" },
      })
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.accounts).toHaveLength(1)
    expect(res.data.accounts[0]).toMatchObject({ accountId: "acc-wages", actualMinor: "8000" })
    expect(res.data.accounts[0]?.costTypes.map((c) => c.costTypeId)).toEqual(["type-labor", "type-machine"])
    expect(res.data.actualMinor).toBe("8000")
    expect(res.data.differenceMinor).toBe("500")
    expect(res.data.variance).toBe("UNDER")
    expect(res.data.actualComplete).toBe(true)
  })

  it("reports a cost type with no expense account as incomplete, not as a zero", async () => {
    const res = await run(
      absorptionReports({
        account,
        costTypes: [laborType, overheadType],
        absorbed: "6000",
        movement: "6000",
        actuals: { "acc-wages": "4000" },
      })
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.incomplete).toEqual([{ costTypeId: "type-overhead", costTypeName: "Overhead", absorbedMinor: "1000" }])
    expect(res.data.actualComplete).toBe(false)
    expect(res.data.actualMinor).toBe("4000")
    expect(res.data.differenceMinor).toBe("-2000")
    expect(res.data.variance).toBe("OVER")
  })

  it("counts nothing as absorbed when the organization has no mapped absorption account", async () => {
    const res = await run(
      absorptionReports({ account: null, costTypes: [laborType], absorbed: "9999", movement: "9999", actuals: { "acc-wages": "4000" } })
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.absorbedAccount).toBeNull()
    expect(res.data.absorbedMinor).toBe("0")
    expect(res.data.accountMovementMinor).toBeNull()
    expect(res.data.accountCheck).toBe("UNMAPPED")
    expect(res.data.variance).toBe("UNDER")
  })

  it("flags the absorption account when something other than the assembly journals moved it", async () => {
    const res = await run(
      absorptionReports({ account, costTypes: [laborType], absorbed: "5000", movement: "9000", actuals: { "acc-wages": "5000" } })
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.accountCheck).toBe("MISMATCH")
    expect(res.data.accountMovementMinor).toBe("9000")
    expect(res.data.variance).toBe("NONE")
  })

  it("treats an organization with no cost types as complete, not incomplete", async () => {
    const res = await run(absorptionReports({ account, costTypes: [], absorbed: "0", movement: "0" }))
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.actualComplete).toBe(true)
    expect(res.data.actualMinor).toBe("0")
    expect(res.data.variance).toBe("NONE")
  })

  it("refuses without read:assembly-order", async () => {
    const res = await run(absorptionReports({ account }), false)
    expect(!res.success && res.error).toBe("ROLE_PERMISSION_DENIED")
  })
})

describe("assembly reconciliation", () => {
  it("passes when every invariant has no offenders", async () => {
    const res = await service(fakeReconciliation()).reconciliation("u", "org-1")
    expect(res.success && res.data.ok).toBe(true)
    expect(res.success && res.data.invariants.map((i) => i.id)).toEqual([...ASSEMBLY_RECONCILIATION_INVARIANT_IDS])
    expect(res.success && res.data.checkedAt).toBe("2026-12-04T09:00:00.000Z")
    expect(res.success && res.data.invariants.every((i) => i.status === "pass" && i.offenderCount === 0)).toBe(true)
  })

  it("is not ok when one invariant has offenders, and names it with its offenders", async () => {
    const res = await service(fakeReconciliation({ i1: bad })).reconciliation("u", "org-1")
    expect(res.success && res.data.ok).toBe(false)
    const i1 = res.success ? res.data.invariants.find((i) => i.id === "I1")! : undefined
    expect(i1).toMatchObject({ status: "fail", offenderCount: 3 })
    expect(i1?.offenders[0]).toMatchObject({ ref: "order-1" })
    expect(res.success && res.data.invariants.filter((i) => i.status === "fail").map((i) => i.id)).toEqual(["I1"])
  })

  it("keeps the skipped count separate from the failures", async () => {
    const res = await service(
      fakeReconciliation({ i5: { count: 0, skipped: 2, offenders: [] } })
    ).reconciliation("u", "org-1")
    const i5 = res.success ? res.data.invariants.find((i) => i.id === "I5")! : undefined
    expect(i5).toMatchObject({ status: "pass", offenderCount: 0, skippedCount: 2 })
    expect(res.success && res.data.ok).toBe(true)
  })

  it("refuses without read:assembly-order", async () => {
    const res = await service(fakeReconciliation(), false).reconciliation("u", "org-1")
    expect(res).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
  })

  it("checks every organization with assembly orders and names the failing invariants", async () => {
    const failing = new Set(["org-2"])
    const rec = {
      i1: async (orgId: string) => (failing.has(orgId) ? bad : clean),
      i2: async () => clean,
      i3: async () => clean,
      i4: async () => clean,
      i5: async () => clean,
      i6: async () => clean,
      organizationsWithAssemblyOrders: async () => ["org-1", "org-2"],
    } as unknown as AssemblyReconciliationRepository
    const out = await service(rec).checkAllOrganizations()
    expect(out.checked).toBe(2)
    expect(out.failing).toEqual([{ orgId: "org-2", invariants: ["I1"] }])
  })

  it("runs every invariant for the organization it was asked about", async () => {
    const seen: string[] = []
    const rec = {
      i1: async (orgId: string) => { seen.push(`i1:${orgId}`); return clean },
      i2: async (orgId: string) => { seen.push(`i2:${orgId}`); return clean },
      i3: async (orgId: string) => { seen.push(`i3:${orgId}`); return clean },
      i4: async (orgId: string) => { seen.push(`i4:${orgId}`); return clean },
      i5: async (orgId: string) => { seen.push(`i5:${orgId}`); return clean },
      i6: async (orgId: string) => { seen.push(`i6:${orgId}`); return clean },
    } as unknown as AssemblyReconciliationRepository
    await service(rec).reconcile("org-9")
    expect(seen.sort()).toEqual(["i1:org-9", "i2:org-9", "i3:org-9", "i4:org-9", "i5:org-9", "i6:org-9"])
  })

  it("sums the orders summary across statuses and warehouses", async () => {
    const reports = {
      ...emptyReports,
      ordersSummary: async () => [
        { status: "POSTED", warehouseId: "w1", warehouseName: "Main", orders: 2, totalCostMinor: "5000", currency: "EGP" },
        { status: "DRAFT", warehouseId: "w1", warehouseName: "Main", orders: 1, totalCostMinor: "0", currency: null },
      ],
    } as unknown as AssemblyReportsRepository
    const res = await service(fakeReconciliation(), true, reports).ordersSummary("u", "org-1", { from: "2026-12-01", to: "2026-12-31" })
    expect(res.success && res.data.totalOrders).toBe(3)
    expect(res.success && res.data.totalCostMinor).toBe("5000")
    expect(res.success && res.data.from).toBe("2026-12-01")
    expect(res.success && res.data.rows).toHaveLength(2)
  })

  it("breaks one order down and computes the cost per base unit", async () => {
    const reports = {
      ...emptyReports,
      costBreakdownHeader: async () => ({
        orderId: "o1",
        number: "ASM-1",
        status: "POSTED",
        currency: "EGP",
        materialCostMinor: "2200",
        additionalCostMinor: "500",
        totalCostMinor: "2700",
        outputBaseQty: "10.000000",
      }),
      costBreakdownComponents: async () => [{ itemId: "i1", itemName: "Part", baseQty: "20.000000", valueMinor: "2200" }],
      costBreakdownCosts: async () => [{ costTypeId: "t1", costTypeName: "Labor", description: null, amountMinor: "500" }],
    } as unknown as AssemblyReportsRepository
    const res = await service(fakeReconciliation(), true, reports).costBreakdown("u", "org-1", "o1")
    expect(res.success && res.data.costPerUnitMinor).toBe("270.000000")
    expect(res.success && res.data.components[0]).toMatchObject({ itemId: "i1", valueMinor: "2200" })
    expect(res.success && res.data.additionalCosts[0]).toMatchObject({ costTypeName: "Labor", amountMinor: "500" })
  })

  it("returns not found for a cost breakdown of an order that does not exist", async () => {
    const res = await service(fakeReconciliation()).costBreakdown("u", "org-1", "missing")
    expect(res).toMatchObject({ success: false, error: "ASSEMBLY_ORDER_NOT_FOUND" })
  })

  it("passes the component usage through with its total", async () => {
    const reports = {
      ...emptyReports,
      componentUsage: async () => ({
        rows: [
          {
            itemId: "i1",
            itemName: "Part",
            actualBaseQty: "22.000000",
            plannedBaseQty: "20.000000",
            varianceBaseQty: "2.000000",
            orders: 1,
            ordersWithoutPlan: 0,
          },
        ],
        total: 1,
      }),
    } as unknown as AssemblyReportsRepository
    const res = await service(fakeReconciliation(), true, reports).componentUsage("u", "org-1", { limit: 50, offset: 0 })
    expect(res.success && res.data.total).toBe(1)
    expect(res.success && res.data.rows[0]).toMatchObject({ actualBaseQty: "22.000000", varianceBaseQty: "2.000000" })
  })

  it("refuses every report without read:assembly-order", async () => {
    const s = service(fakeReconciliation(), false)
    for (const res of [
      await s.ordersSummary("u", "org-1", {}),
      await s.costBreakdown("u", "org-1", "o1"),
      await s.componentUsage("u", "org-1", { limit: 50, offset: 0 }),
    ]) {
      expect(res).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
    }
  })
})
