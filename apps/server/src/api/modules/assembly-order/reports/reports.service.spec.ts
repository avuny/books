import { describe, expect, it } from "vitest"
import { ASSEMBLY_RECONCILIATION_INVARIANT_IDS } from "@avuny/contracts"
import { createAssemblyReconciliation } from "./reports.service.js"
import type { AssemblyReconciliationRepository } from "./reconciliation.repository.js"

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

const service = (rec: AssemblyReconciliationRepository, allowed = true) =>
  createAssemblyReconciliation({
    reconciliation: rec,
    permissions: { check: async () => allowed },
    now: () => new Date("2026-12-04T09:00:00.000Z"),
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
})
