import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  getEntitlementSnapshot,
  recomputeEntitlements,
  transitionSubscription,
} from "@avuny/entitlements"
import { planVersions, plans, subscriptions } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  setModuleOverride,
  type TestApp,
} from "./test-support/index.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))
const policy = { graceDays: 7 }

/**
 * SPEC 3.2 and R8: an expired or canceled subscription falls back to the default plan, and the
 * organization is `restricted` only for what exceeds it. Nothing computed "exceeds it" before
 * #2139, so every canceled organization resolved to `full`, and `full` locks the modules it no
 * longer has instead of winding them down — the customer loses the read and export that the same
 * rule promises. These two cases state the rule in both directions: above the fallback plan the
 * organization goes read only, on the fallback plan it stays full.
 */
describe("a canceled subscription is restricted only for what exceeds the fallback plan (#2139)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
  })

  const publishedVersion = async (planId: string) => {
    const [version] = await db
      .select({ id: planVersions.id })
      .from(planVersions)
      .where(
        and(
          eq(planVersions.planId, planId),
          eq(planVersions.status, "published")
        )
      )
    return version?.id
  }

  it("an organization above the fallback plan goes read only when its period ends", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, org.id))

    // A paid period, so the cancel has a period to run to, and a module the organization actually
    // uses, so the wind-down has something to keep readable.
    await db
      .update(subscriptions)
      .set({
        status: "active",
        currentPeriodStart: day(1),
        currentPeriodEnd: day(30),
      })
      .where(eq(subscriptions.id, existing!.id))
    await setModuleOverride(org.id, "module.sales", true, "fallback-plan test")
    await recomputeEntitlements(db, org.id, { cause: "fallback-plan test" })

    const before = await getEntitlementSnapshot(db, org.id)
    expect(before.modules.sales.state).toBe("enabled")

    // Cancelling keeps access to the end of the paid period.
    expect(
      await transitionSubscription(
        db,
        existing!.id,
        { type: "cancel_requested", at: day(40) },
        { policy }
      )
    ).toMatchObject({ ok: true, status: "canceling", accessState: "full" })

    // The period ends: the plan the organization is losing grants more than the fallback plan, so
    // access becomes read only rather than full.
    expect(
      await transitionSubscription(
        db,
        existing!.id,
        { type: "period_ended", at: day(60) },
        { policy }
      )
    ).toMatchObject({ ok: true, status: "canceled", accessState: "restricted" })

    const after = await getEntitlementSnapshot(db, org.id)
    // One comparison, so a red run reports the actual state beside the expected one.
    expect({
      accessState: after.accessState,
      sales: after.modules.sales.state,
    }).toEqual({ accessState: "restricted", sales: "winding_down" })
  })

  it("an organization on the fallback plan itself stays full", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const [free] = await db
      .select()
      .from(plans)
      .where(eq(plans.code, "free"))
    expect(free).toBeDefined()
    const versionId = await publishedVersion(free!.id)
    expect(versionId).toBeDefined()

    // Put the organization on the fallback plan itself, and resolve its snapshot from it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, org.id))
    const [sub] = await db
      .insert(subscriptions)
      .values({
        orgId: org.id,
        planId: free!.id,
        planVersionId: versionId!,
        status: "active",
        currentPeriodStart: day(1),
        currentPeriodEnd: day(30),
      })
      .returning()
    await recomputeEntitlements(db, org.id, { cause: "fallback-plan test" })

    expect(
      await transitionSubscription(
        db,
        sub!.id,
        { type: "cancel_requested", at: day(40) },
        { policy }
      )
    ).toMatchObject({ ok: true, status: "canceling" })

    // Nothing above the fallback plan is being taken away, so there is nothing to restrict.
    expect(
      await transitionSubscription(
        db,
        sub!.id,
        { type: "period_ended", at: day(60) },
        { policy }
      )
    ).toMatchObject({ ok: true, status: "canceled", accessState: "full" })

    expect((await getEntitlementSnapshot(db, org.id)).accessState).toBe("full")
  })
})
