import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import { planEntitlements, planVersions, plans, sql } from "@avuny/db"
import { createTestApp } from "./test-support/index.js"
import { seedStage } from "./test-support/seed-stage.js"
import {
  backfillDefaultPlan,
  backfillStarterFeatures,
  backfillStarterModules,
  syncSystemPlans,
} from "./plan.seed.js"

describe("syncSystemPlans (real database)", () => {
  let db: typeof import("./db.js").db
  beforeAll(async () => {
    await createTestApp()
    db = (await import("./db.js")).db
  })

  const modulesOf = async (code: string) => {
    const [plan] = await db.select().from(plans).where(eq(plans.code, code))
    const [version] = plan
      ? await db
          .select()
          .from(planVersions)
          .where(
            and(
              eq(planVersions.planId, plan.id),
              eq(planVersions.status, "published")
            )
          )
      : []
    const rows = version
      ? await db
          .select()
          .from(planEntitlements)
          .where(eq(planEntitlements.planVersionId, version.id))
      : []
    return { plan, version, rows }
  }

  /** Plans that carry `metadata.defaultForNewOrgs`, as the recompute reads it. */
  const flaggedPlans = async () => {
    const all = await db.select().from(plans)
    return all
      .filter(
        (p) =>
          (p.metadata as { defaultForNewOrgs?: boolean }).defaultForNewOrgs ===
          true
      )
      .map((p) => p.code)
      .sort()
  }

  const clearDefaultFlag = () =>
    db
      .update(plans)
      .set({ metadata: sql`${plans.metadata} - 'defaultForNewOrgs'` })

  const flagPlan = (code: string) =>
    db
      .update(plans)
      .set({
        metadata: sql`${plans.metadata} || '{"defaultForNewOrgs": true}'::jsonb`,
      })
      .where(eq(plans.code, code))

  it("creates the four system plans with their module entitlements", async () => {
    for (const def of SYSTEM_PLANS) {
      const { plan, version, rows } = await modulesOf(def.code)
      expect(version?.version).toBe(1)
      expect(plan?.isPublic).toBe(def.isPublic)
      expect(plan?.isPurchasable).toBe(def.isPurchasable)
      expect(plan?.trialDays).toBe(def.trialDays)
      const expected = systemPlanEntitlements(def)
      expect(
        rows
          .filter((r) => r.key.startsWith("module."))
          .map((r) => [r.key, r.value])
          .sort()
      ).toEqual(expected.map((e) => [e.key, e.value]).sort())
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

  it("does not touch legacy either: admins own every plan after the first insert", async () => {
    const { rows } = await modulesOf("legacy")
    const row = rows.find((r) => r.key === "module.assembly")!
    await db.delete(planEntitlements).where(eq(planEntitlements.id, row.id))
    const summary = await syncSystemPlans(db)
    expect(summary).toEqual({ plansCreated: 0, entitlementsInserted: 0 })
    expect(
      (await modulesOf("legacy")).rows.find((r) => r.key === "module.assembly")
    ).toBeUndefined()
    // restore for other tests in this file's database
    const { version } = await modulesOf("legacy")
    await db.insert(planEntitlements).values({
      planVersionId: version!.id,
      key: "module.assembly",
      kind: "module",
      value: true,
    })
  })

  it("flags exactly one starter default plan for new organizations", async () => {
    const all = await db.select().from(plans)
    const flagged = all.filter(
      (p) => (p.metadata as { defaultForNewOrgs?: boolean }).defaultForNewOrgs
    )
    expect(flagged.map((p) => p.code)).toEqual(["free"])
  })

  // Each seed call is wrapped in `seedStage` (#1031): the vitest timeout says only that the test
  // took 30 s, so a slow run now names the stage that was slow instead of leaving the next person
  // to work out whether the database, a lock or the seed itself was the problem.
  it("backfills starter features once and does not re-add one an admin removed", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    await seedStage("backfillStarterFeatures (first call)", () =>
      backfillStarterFeatures(db, { recompute: false })
    )
    const key = "feature.multi_unit"
    const free = await modulesOf("free")
    expect(free.rows.find((r) => r.key === key)?.value).toBe(true)

    await db
      .delete(planEntitlements)
      .where(
        and(
          eq(planEntitlements.planVersionId, free.version!.id),
          eq(planEntitlements.key, key)
        )
      )
    const again = await seedStage("backfillStarterFeatures (second call)", () =>
      backfillStarterFeatures(db)
    )
    expect(again.entitlementsInserted).toBe(0)
    expect(
      (await modulesOf("free")).rows.find((r) => r.key === key)
    ).toBeUndefined()
  })

  it("backfills CRM and HR into Pro and Max once, never into Free", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    await seedStage("backfillStarterModules", () =>
      backfillStarterModules(db, { recompute: false })
    )
    for (const code of ["pro", "max"]) {
      const { rows } = await modulesOf(code)
      expect(rows.find((r) => r.key === "module.crm")?.value).toBe(true)
      expect(rows.find((r) => r.key === "module.hr_core")?.value).toBe(true)
    }
    const free = await modulesOf("free")
    expect(free.rows.find((r) => r.key === "module.crm")?.value).not.toBe(true)
    const again = await backfillStarterModules(db)
    expect(again.entitlementsInserted).toBe(0)
  })

  it("restores the default plan flag when no plan carries it (#1039)", async () => {
    await clearDefaultFlag()
    // An old timestamp, so the assertion below proves the repair moves it rather than reading
    // whatever the row happened to carry.
    await db
      .update(plans)
      .set({ updatedAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(plans.code, "free"))
    expect(await flaggedPlans()).toEqual([])

    expect(await backfillDefaultPlan(db)).toEqual({ repaired: "free" })
    expect(await flaggedPlans()).toEqual(["free"])
    const [repaired] = await db.select().from(plans).where(eq(plans.code, "free"))
    expect(repaired!.updatedAt.getTime()).toBeGreaterThan(
      Date.parse("2021-01-01T00:00:00Z")
    )

    // Idempotent: the next deploy finds the flag and changes nothing.
    expect(await backfillDefaultPlan(db)).toEqual({ repaired: null })
    expect(await flaggedPlans()).toEqual(["free"])
  })

  it("does not move a default an admin set on another plan (#1039)", async () => {
    await clearDefaultFlag()
    await flagPlan("pro")
    expect(await flaggedPlans()).toEqual(["pro"])

    expect(await backfillDefaultPlan(db)).toEqual({ repaired: null })
    expect(await flaggedPlans()).toEqual(["pro"])

    // Put the catalog default back for the rest of the suite.
    await clearDefaultFlag()
    await flagPlan("free")
    expect(await flaggedPlans()).toEqual(["free"])
  })
})
