import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import { planEntitlements, plans } from "@avuny/db"
import { createTestApp } from "./test-support/index.js"
import { syncSystemPlans } from "./plan.seed.js"

describe("syncSystemPlans (real database)", () => {
  let db: typeof import("./db.js").db
  beforeAll(async () => {
    await createTestApp()
    db = (await import("./db.js")).db
  })

  const modulesOf = async (code: string) => {
    const [plan] = await db.select().from(plans).where(eq(plans.code, code))
    const rows = plan
      ? await db
          .select()
          .from(planEntitlements)
          .where(eq(planEntitlements.planId, plan.id))
      : []
    return { plan, rows }
  }

  it("creates the four system plans with their module entitlements", async () => {
    for (const def of SYSTEM_PLANS) {
      const { plan, rows } = await modulesOf(def.code)
      expect(plan?.isPublic).toBe(def.isPublic)
      expect(plan?.isPurchasable).toBe(def.isPurchasable)
      expect(plan?.trialDays).toBe(def.trialDays)
      const expected = systemPlanEntitlements(def)
      expect(rows.map((r) => [r.key, r.value]).sort()).toEqual(
        expected.map((e) => [e.key, e.value]).sort()
      )
    }
  })

  it("is idempotent and does not overwrite admin edits on non-legacy plans", async () => {
    const { plan, rows } = await modulesOf("free")
    const sales = rows.find((r) => r.key === "module.sales")!
    await db
      .update(planEntitlements)
      .set({ value: true })
      .where(eq(planEntitlements.id, sales.id))
    await db
      .update(plans)
      .set({ name: "Free (edited)" })
      .where(eq(plans.id, plan!.id))
    const summary = await syncSystemPlans(db)
    expect(summary).toEqual({ plansCreated: 0, entitlementsInserted: 0 })
    const after = await modulesOf("free")
    expect(after.plan?.name).toBe("Free (edited)")
    expect(after.rows.find((r) => r.key === "module.sales")?.value).toBe(true)
  })

  it("re-adds a missing module to legacy only", async () => {
    const { rows } = await modulesOf("legacy")
    const row = rows.find((r) => r.key === "module.assembly")!
    await db.delete(planEntitlements).where(eq(planEntitlements.id, row.id))
    const summary = await syncSystemPlans(db)
    expect(summary.entitlementsInserted).toBe(1)
    expect(
      (await modulesOf("legacy")).rows.find((r) => r.key === "module.assembly")
        ?.value
    ).toBe(true)
  })
})
