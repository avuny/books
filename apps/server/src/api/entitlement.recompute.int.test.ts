import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  EntitlementOrganizationNotFoundError,
  getEntitlementSnapshot,
  recomputeEntitlements,
} from "@avuny/entitlements"
import {
  organizationActivityLogs,
  organizationEntitlements,
  organizationModules,
  planEntitlements,
  planVersions,
  plans,
  subscriptions,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

/** Snapshot recompute on a real database (R5, R8, R22, AC10). */
describe("recomputeEntitlements (real database)", () => {
  let db: typeof import("./db.js").db
  let orgId: string

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    const created = await createUserWithOrganization(app.app)
    orgId = created.org.id
  })

  const logs = async (action: string) =>
    db
      .select()
      .from(organizationActivityLogs)
      .where(
        and(
          eq(organizationActivityLogs.orgId, orgId),
          eq(organizationActivityLogs.action, action as never)
        )
      )

  it("gives a new organization a snapshot on the Free plan (R8)", async () => {
    const [row] = await db
      .select()
      .from(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, orgId))
    expect(row?.version).toBe(1)
    const snap = await getEntitlementSnapshot(db, orgId)
    expect(snap.modules.core.state).toBe("enabled")
    expect(snap.modules.inventory.state).toBe("enabled")
    expect(snap.modules.sales.state).not.toBe("enabled")
  })

  it("does not bump the version when nothing changed", async () => {
    const result = await recomputeEntitlements(db, orgId, {
      cause: "test_noop",
    })
    expect(result.changed).toBe(false)
    expect(result.snapshot.version).toBe(1)
  })

  it("moves to a new plan: bumps the version and audits before and after (R5, R22)", async () => {
    const [pro] = await db.select().from(plans).where(eq(plans.code, "pro"))
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
    await db
      .insert(subscriptions)
      .values({ orgId, planId: pro!.id, status: "active" })
    const result = await recomputeEntitlements(db, orgId, {
      cause: "test_plan_change",
      reason: "upgrade",
    })
    expect(result.changed).toBe(true)
    expect(result.snapshot.version).toBe(2)
    // Pro entitles sales, but the module stays off until the owner switches it on (defaultOn false).
    expect(result.snapshot.modules.sales.entitled).toBe(true)
    expect(result.snapshot.modules.sales.state).not.toBe("enabled")
    const recomputed = await logs("entitlement.recomputed")
    expect(recomputed.length).toBeGreaterThanOrEqual(2)
    const last = recomputed.find(
      (l) => (l.metadata as { toVersion: number }).toVersion === 2
    )
    expect(last?.metadata).toMatchObject({
      cause: "test_plan_change",
      reason: "upgrade",
      planCode: "pro",
      fromVersion: 1,
    })
  })

  it("applies owner switches and audits each module change", async () => {
    const [row] = await db
      .insert(organizationModules)
      .values({ orgId, moduleKey: "module.sales", enabled: true })
      .returning()
    const on = await recomputeEntitlements(db, orgId, {
      cause: "test_switch_on",
    })
    expect(on.snapshot.version).toBe(3)
    expect(on.snapshot.modules.sales.state).toBe("enabled")
    const enabled = await logs("entitlement.module_enabled")
    expect(
      enabled.map((l) => (l.metadata as { module: string }).module)
    ).toContain("sales")

    await db
      .update(organizationModules)
      .set({ enabled: false })
      .where(eq(organizationModules.id, row!.id))
    const off = await recomputeEntitlements(db, orgId, {
      cause: "test_switch_off",
    })
    expect(off.snapshot.version).toBe(4)
    expect(off.snapshot.modules.sales.state).not.toBe("enabled")
    const disabled = await logs("entitlement.module_disabled")
    expect(
      disabled.map((l) => (l.metadata as { module: string }).module)
    ).toContain("sales")
  })

  it("uses the pinned plan version, and follows the published one when unpinned (Q20)", async () => {
    // A plan made for this test, so the shared starter plans stay untouched for other tests.
    const [plan] = await db
      .insert(plans)
      .values({ code: `pin_test_${Date.now()}`, name: "Pin test", tier: 1 })
      .returning()
    const [v1] = await db
      .insert(planVersions)
      .values({
        planId: plan!.id,
        version: 1,
        status: "published",
        publishedAt: new Date(),
      })
      .returning()
    await db.insert(planEntitlements).values([
      {
        planVersionId: v1!.id,
        key: "module.inventory",
        kind: "module",
        value: true,
      },
      {
        planVersionId: v1!.id,
        key: "module.accounting",
        kind: "module",
        value: true,
      },
    ])
    // Publish version 2 without accounting.
    await db
      .update(planVersions)
      .set({ status: "superseded" })
      .where(eq(planVersions.id, v1!.id))
    const [v2] = await db
      .insert(planVersions)
      .values({
        planId: plan!.id,
        version: 2,
        status: "published",
        publishedAt: new Date(),
      })
      .returning()
    await db
      .insert(planEntitlements)
      .values({
        planVersionId: v2!.id,
        key: "module.inventory",
        kind: "module",
        value: true,
      })
    await db
      .insert(organizationModules)
      .values({ orgId, moduleKey: "module.accounting", enabled: true })

    // Sold on version 1 (pinned).
    await db
      .update(subscriptions)
      .set({ planId: plan!.id, planVersionId: v1!.id })
      .where(eq(subscriptions.orgId, orgId))
    const pinned = await recomputeEntitlements(db, orgId, {
      cause: "test_pinned",
    })
    expect(pinned.snapshot.modules.accounting.entitled).toBe(true)

    await db
      .update(subscriptions)
      .set({ planVersionId: null })
      .where(eq(subscriptions.orgId, orgId))
    const unpinned = await recomputeEntitlements(db, orgId, {
      cause: "test_unpinned",
    })
    expect(unpinned.snapshot.modules.accounting.entitled).toBe(false)
  })

  it("refuses an organization that does not exist, writing nothing (#1514)", async () => {
    const unknown = "00000000-0000-0000-0000-000000000000"
    await expect(
      recomputeEntitlements(db, unknown, { cause: "test_unknown_org" })
    ).rejects.toBeInstanceOf(EntitlementOrganizationNotFoundError)
    const rows = await db
      .select()
      .from(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, unknown))
    expect(rows).toEqual([])
  })

  // Locking proof: needs real transactions (docs/TESTING.md), which CI sets up.
  it.skipIf(!process.env.LOCAL_NEON_WS_PORT)(
    "serializes concurrent first recomputes: both succeed, one row, one audit (#1514)",
    async () => {
      const app = await createTestApp()
      const created = await createUserWithOrganization(app.app)
      const freshOrgId = created.org.id
      await db
        .delete(organizationEntitlements)
        .where(eq(organizationEntitlements.orgId, freshOrgId))

      const results = await Promise.all([
        recomputeEntitlements(db, freshOrgId, { cause: "test_concurrent" }),
        recomputeEntitlements(db, freshOrgId, { cause: "test_concurrent" }),
      ])
      expect(results.map((r) => r.snapshot.version)).toEqual([1, 1])
      expect(results.filter((r) => r.changed)).toHaveLength(1)

      const rows = await db
        .select()
        .from(organizationEntitlements)
        .where(eq(organizationEntitlements.orgId, freshOrgId))
      expect(rows).toHaveLength(1)
      const audits = await db
        .select()
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, freshOrgId),
            eq(
              organizationActivityLogs.action,
              "entitlement.recomputed" as never
            )
          )
        )
      expect(
        audits.filter(
          (l) =>
            (l.metadata as { cause: string }).cause === "test_concurrent"
        )
      ).toHaveLength(1)
    }
  )
})
