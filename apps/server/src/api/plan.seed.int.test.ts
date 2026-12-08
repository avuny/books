import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "drizzle-orm"
import {
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import {
  LOCAL_NEON_PROXY_HOST,
  planEntitlements,
  planVersions,
  plans,
  sql,
  type Database,
} from "@avuny/db"
import { createTestApp } from "./test-support/index.js"
import {
  backfillDefaultPlan,
  backfillStarterFeatures,
  backfillStarterModules,
  syncSystemPlans,
} from "./plan.seed.js"

class RollbackSignal extends Error {
  constructor() {
    super("test-rollback")
  }
}

const usesRealTransactions = (): boolean => {
  try {
    const url = new URL(process.env.DATABASE_URL ?? "")
    if (url.hostname !== LOCAL_NEON_PROXY_HOST) return true
  } catch {
    return false
  }
  const port = Number(process.env.LOCAL_NEON_WS_PORT)
  return Number.isInteger(port) && port > 0
}

describe("syncSystemPlans (real database)", () => {
  let db: Database
  const systemCodes = SYSTEM_PLANS.map((p) => p.code)

  beforeAll(async () => {
    await createTestApp()
    db = (await import("./db.js")).db
    await syncSystemPlans(db)
  })

  const withRollback = async (run: (tx: Database) => Promise<void>) => {
    if (usesRealTransactions()) {
      try {
        await db.transaction(async (tx) => {
          await run(tx)
          throw new RollbackSignal()
        })
      } catch (err) {
        if (!(err instanceof RollbackSignal)) throw err
      }
      return
    }

    const planRows = await db
      .select()
      .from(plans)
      .where(inArray(plans.code, systemCodes))
    const planIds = planRows.map((p) => p.id)
    const versionRows = planIds.length
      ? await db
          .select()
          .from(planVersions)
          .where(inArray(planVersions.planId, planIds))
      : []
    const versionIds = versionRows.map((v) => v.id)
    const entitlementRows = versionIds.length
      ? await db
          .select()
          .from(planEntitlements)
          .where(inArray(planEntitlements.planVersionId, versionIds))
      : []

    try {
      await run(db)
    } finally {
      for (const plan of planRows) {
        await db
          .update(plans)
          .set({
            name: plan.name,
            metadata: plan.metadata,
            updatedAt: plan.updatedAt,
          })
          .where(eq(plans.id, plan.id))
      }
      if (versionIds.length > 0) {
        await db
          .delete(planEntitlements)
          .where(inArray(planEntitlements.planVersionId, versionIds))
      }
      if (entitlementRows.length > 0) {
        await db.insert(planEntitlements).values(entitlementRows)
      }
    }
  }

  const modulesOf = async (conn: Database, code: string) => {
    const [plan] = await conn.select().from(plans).where(eq(plans.code, code))
    const [version] = plan
      ? await conn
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
      ? await conn
          .select()
          .from(planEntitlements)
          .where(eq(planEntitlements.planVersionId, version.id))
      : []
    return { plan, version, rows }
  }

  /** Plans that carry `metadata.defaultForNewOrgs`, as the recompute reads it. */
  const flaggedPlans = async (conn: Database) => {
    const all = await conn.select().from(plans)
    return all
      .filter(
        (p) =>
          (p.metadata as { defaultForNewOrgs?: boolean }).defaultForNewOrgs ===
          true
      )
      .map((p) => p.code)
      .sort()
  }

  const clearDefaultFlag = (conn: Database) =>
    conn
      .update(plans)
      .set({ metadata: sql`${plans.metadata} - 'defaultForNewOrgs'` })

  const flagPlan = (conn: Database, code: string) =>
    conn
      .update(plans)
      .set({
        metadata: sql`${plans.metadata} || '{"defaultForNewOrgs": true}'::jsonb`,
      })
      .where(eq(plans.code, code))

  it("creates the four system plans with their module entitlements", async () => {
    for (const def of SYSTEM_PLANS) {
      const { plan, version, rows } = await modulesOf(db, def.code)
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
    await withRollback(async (tx) => {
      const { plan, rows } = await modulesOf(tx, "free")
      const sales = rows.find((r) => r.key === "module.sales")!
      await tx
        .update(planEntitlements)
        .set({ value: true })
        .where(eq(planEntitlements.id, sales.id))
      await tx
        .update(plans)
        .set({ name: "Free (edited)" })
        .where(eq(plans.id, plan!.id))
      const summary = await syncSystemPlans(tx)
      expect(summary).toEqual({ plansCreated: 0, entitlementsInserted: 0 })
      const after = await modulesOf(tx, "free")
      expect(after.plan?.name).toBe("Free (edited)")
      expect(after.rows.find((r) => r.key === "module.sales")?.value).toBe(true)
    })
  })

  it("does not touch legacy either: admins own every plan after the first insert", async () => {
    await withRollback(async (tx) => {
      const { rows } = await modulesOf(tx, "legacy")
      const row = rows.find((r) => r.key === "module.assembly")!
      await tx.delete(planEntitlements).where(eq(planEntitlements.id, row.id))
      const summary = await syncSystemPlans(tx)
      expect(summary).toEqual({ plansCreated: 0, entitlementsInserted: 0 })
      expect(
        (await modulesOf(tx, "legacy")).rows.find(
          (r) => r.key === "module.assembly"
        )
      ).toBeUndefined()
    })
  })

  it("flags exactly one starter default plan for new organizations", async () => {
    const all = await db.select().from(plans)
    const flagged = all.filter(
      (p) => (p.metadata as { defaultForNewOrgs?: boolean }).defaultForNewOrgs
    )
    expect(flagged.map((p) => p.code)).toEqual(["free"])
  })

  it("backfills starter features once and does not re-add one an admin removed", async () => {
    await withRollback(async (tx) => {
      await backfillStarterFeatures(tx, { recompute: false })
      const key = "feature.multi_unit"
      const free = await modulesOf(tx, "free")
      expect(free.rows.find((r) => r.key === key)?.value).toBe(true)

      await tx
        .delete(planEntitlements)
        .where(
          and(
            eq(planEntitlements.planVersionId, free.version!.id),
            eq(planEntitlements.key, key)
          )
        )
      const again = await backfillStarterFeatures(tx, { recompute: false })
      expect(again.entitlementsInserted).toBe(0)
      expect(
        (await modulesOf(tx, "free")).rows.find((r) => r.key === key)
      ).toBeUndefined()
    })
  })

  it("backfills CRM and HR into Pro and Max once, never into Free", async () => {
    await withRollback(async (tx) => {
      await backfillStarterModules(tx, { recompute: false })
      for (const code of ["pro", "max"]) {
        const { rows } = await modulesOf(tx, code)
        expect(rows.find((r) => r.key === "module.crm")?.value).toBe(true)
        expect(rows.find((r) => r.key === "module.hr_core")?.value).toBe(true)
      }
      const free = await modulesOf(tx, "free")
      expect(free.rows.find((r) => r.key === "module.crm")?.value).not.toBe(
        true
      )
      const again = await backfillStarterModules(tx, { recompute: false })
      expect(again.entitlementsInserted).toBe(0)
    })
  })

  it("restores the default plan flag when no plan carries it (#1039)", async () => {
    await withRollback(async (tx) => {
      await clearDefaultFlag(tx)
      // An old timestamp, so the assertion below proves the repair moves it rather than reading
      // whatever the row happened to carry.
      await tx
        .update(plans)
        .set({ updatedAt: new Date("2020-01-01T00:00:00Z") })
        .where(eq(plans.code, "free"))
      expect(await flaggedPlans(tx)).toEqual([])

      expect(await backfillDefaultPlan(tx)).toEqual({ repaired: "free" })
      expect(await flaggedPlans(tx)).toEqual(["free"])
      const [repaired] = await tx
        .select()
        .from(plans)
        .where(eq(plans.code, "free"))
      expect(repaired!.updatedAt.getTime()).toBeGreaterThan(
        Date.parse("2021-01-01T00:00:00Z")
      )

      // Idempotent: the next deploy finds the flag and changes nothing.
      expect(await backfillDefaultPlan(tx)).toEqual({ repaired: null })
      expect(await flaggedPlans(tx)).toEqual(["free"])
    })
  })

  it("does not move a default an admin set on another plan (#1039)", async () => {
    await withRollback(async (tx) => {
      await clearDefaultFlag(tx)
      await flagPlan(tx, "pro")
      expect(await flaggedPlans(tx)).toEqual(["pro"])

      expect(await backfillDefaultPlan(tx)).toEqual({ repaired: null })
      expect(await flaggedPlans(tx)).toEqual(["pro"])
    })

    expect(await flaggedPlans(db)).toEqual(["free"])
  })
})
