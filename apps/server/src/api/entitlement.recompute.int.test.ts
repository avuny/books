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
    expect(result.snapshot.modules.sales.state).toBe("enabled")
    const recomputed = await logs("entitlement.recomputed")
    expect(recomputed.length).toBeGreaterThanOrEqual(2)
    const enabled = await logs("entitlement.module_enabled")
    expect(
      enabled.map((l) => (l.metadata as { module: string }).module)
    ).toContain("sales")
  })

  it("applies an owner switch and audits the module change", async () => {
    await db
      .insert(organizationModules)
      .values({ orgId, moduleKey: "module.sales", enabled: false })
    const result = await recomputeEntitlements(db, orgId, {
      cause: "test_switch",
    })
    expect(result.snapshot.version).toBe(3)
    expect(result.snapshot.modules.sales.state).not.toBe("enabled")
    const disabled = await logs("entitlement.module_disabled")
    expect(
      disabled.map((l) => (l.metadata as { module: string }).module)
    ).toContain("sales")
  })
})
