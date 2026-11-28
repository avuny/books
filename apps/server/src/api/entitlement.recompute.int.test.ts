import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  getEntitlementSnapshot,
  recomputeEntitlements,
} from "@avuny/entitlements"
import {
  organizationActivityLogs,
  organizationEntitlements,
  organizationModules,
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
})
