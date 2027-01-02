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
  type TestApp,
} from "./test-support/index.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))

/** S5-01: lifecycle events persist, derive the access state and bump the snapshot (R5). */
describe("subscription lifecycle (real database)", () => {
  let db: typeof import("./db.js").db
  let app: TestApp
  let orgId: string
  let subId: string

  const sub = async () =>
    (
      await db.select().from(subscriptions).where(eq(subscriptions.id, subId))
    )[0]!
  const access = async () =>
    (await getEntitlementSnapshot(db, orgId)).accessState

  beforeAll(async () => {
    app = await createTestApp()
    db = (await import("./db.js")).db
    orgId = (await createUserWithOrganization(app.app)).org.id
    const [plan] = await db
      .insert(plans)
      .values({
        code: `life_${Date.now()}`,
        name: "Lifecycle test",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    // The creation path now subscribes every new organisation on the shipped default (#1736), so
    // this test replaces that subscription rather than adding a second live one: one live
    // subscription per organisation is a database invariant (subscriptions_org_live_uidx).
    await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
    const [s] = await db
      .insert(subscriptions)
      .values({ orgId, planId: plan!.id, status: "created" })
      .returning()
    subId = s!.id
  })

  const go = (event: Parameters<typeof transitionSubscription>[2]) =>
    transitionSubscription(db, subId, event, { policy: { graceDays: 7 } })

  it("pays into active", async () => {
    const r = await go({
      type: "payment_succeeded",
      at: day(1),
      periodStart: day(1),
      periodEnd: day(30),
    })
    expect(r).toMatchObject({ ok: true, status: "active", accessState: "full" })
    expect((await sub()).currentPeriodEnd).toEqual(day(30))
  })

  it("a failed payment starts grace, an older event is ignored", async () => {
    const r = await go({ type: "payment_failed", at: day(30) })
    expect(r).toMatchObject({
      ok: true,
      status: "past_due",
      accessState: "grace",
    })
    expect((await sub()).pastDueSince).toEqual(day(30))
    expect(await access()).toBe("grace")
    const stale = await go({
      type: "payment_succeeded",
      at: day(2),
      periodStart: day(2),
      periodEnd: day(32),
    })
    expect(stale).toMatchObject({ ok: true, ignored: true })
    expect((await sub()).status).toBe("past_due")
  })

  it("recovery returns to active and clears the dunning clock", async () => {
    const r = await go({
      type: "payment_succeeded",
      at: day(32),
      periodStart: day(32),
      periodEnd: day(60),
    })
    expect(r).toMatchObject({ ok: true, status: "active", accessState: "full" })
    expect((await sub()).pastDueSince).toBeNull()
  })

  it("rejects impossible transitions and unknown subscriptions", async () => {
    expect(await go({ type: "trial_ended", at: day(33) })).toMatchObject({
      ok: false,
      code: "INVALID_TRANSITION",
    })
    expect(
      await transitionSubscription(
        db,
        "00000000-0000-4000-8000-000000000000",
        { type: "expire", at: day(33) },
        { policy: { graceDays: 7 } }
      )
    ).toMatchObject({ ok: false, code: "SUBSCRIPTION_NOT_FOUND" })
  })

  it("cancel keeps access, period end ends the subscription", async () => {
    expect(await go({ type: "cancel_requested", at: day(40) })).toMatchObject({
      ok: true,
      status: "canceling",
      accessState: "full",
    })
    const r = await go({ type: "period_ended", at: day(60) })
    expect(r).toMatchObject({ ok: true, status: "canceled" })
    expect(r.ok && r.effects).toContain("downgrade_to_default_plan")
  })
  /**
   * SPEC 3.2 and R8: an expired or canceled subscription falls back to the default plan, and the
   * organization is `restricted` only for what exceeds it. Nothing computed "exceeds it" before
   * #2139, so every canceled or expired organization resolved to `full` — and `accessState` is
   * exactly what the tenant access gate reads to refuse writes (`access-gate.ts`): with the flag
   * always false the read-only rule never applied. These two cases state the rule in both
   * directions.
   *
   * The module states are deliberately not asserted here: whether a module winds down depends on
   * what it was before the lapse, not on this flag, and `lapsed-modules.int.test.ts` already states
   * that rule.
   */
  it("an organization above the fallback plan goes read only when its period ends", async () => {
    const created = await createUserWithOrganization(app.app)
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, created.org.id))

    // A paid period, so the cancel has a period to run to. `lastEventAt` is cleared and the trial
    // columns with it: the creation path stamps the row with the wall clock, and a transition older
    // than that stamp is ignored as stale.
    await db
      .update(subscriptions)
      .set({
        status: "active",
        trialEndsAt: null,
        lastEventAt: null,
        currentPeriodStart: day(1),
        currentPeriodEnd: day(60),
      })
      .where(eq(subscriptions.id, existing!.id))
    await recomputeEntitlements(db, created.org.id, { cause: "fallback-plan test" })

    // Cancelling keeps access to the end of the paid period.
    expect(
      await transitionSubscription(
        db,
        existing!.id,
        { type: "cancel_requested", at: day(40) },
        { policy: { graceDays: 7 } }
      )
    ).toMatchObject({ ok: true, status: "canceling", accessState: "full" })

    // The period ends: the plan the organization is losing grants more than the fallback plan, so
    // access becomes read only rather than full.
    expect(
      await transitionSubscription(
        db,
        existing!.id,
        { type: "period_ended", at: day(70) },
        { policy: { graceDays: 7 } }
      )
    ).toMatchObject({ ok: true, status: "canceled", accessState: "restricted" })

    expect(
      (await getEntitlementSnapshot(db, created.org.id)).accessState
    ).toBe("restricted")
  })

  it("dunning that gives up leaves the organization read only too", async () => {
    const created = await createUserWithOrganization(app.app)
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, created.org.id))
    // The dunning path: a failed payment puts the row in `past_due`, and `expire` is what the sweep
    // applies once the grace window has run out. The row is still live when the access state is
    // computed, which is the ordering the flag depends on.
    await db
      .update(subscriptions)
      .set({
        status: "past_due",
        trialEndsAt: null,
        lastEventAt: null,
        currentPeriodStart: day(1),
        currentPeriodEnd: day(30),
        pastDueSince: day(40),
      })
      .where(eq(subscriptions.id, existing!.id))
    await recomputeEntitlements(db, created.org.id, { cause: "fallback-plan test" })

    expect(
      await transitionSubscription(
        db,
        existing!.id,
        { type: "expire", at: day(70) },
        { policy: { graceDays: 7 } }
      )
    ).toMatchObject({ ok: true, status: "expired", accessState: "restricted" })

    expect(
      (await getEntitlementSnapshot(db, created.org.id)).accessState
    ).toBe("restricted")
  })

  it("an organization on the fallback plan itself stays full", async () => {
    const created = await createUserWithOrganization(app.app)
    const [free] = await db
      .select()
      .from(plans)
      .where(eq(plans.code, "free"))
    expect(free).toBeDefined()
    const [version] = await db
      .select({ id: planVersions.id })
      .from(planVersions)
      .where(
        and(eq(planVersions.planId, free!.id), eq(planVersions.status, "published"))
      )
    expect(version).toBeDefined()

    // Put the organization on the fallback plan itself, and resolve its snapshot from it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, created.org.id))
    const [onFree] = await db
      .insert(subscriptions)
      .values({
        orgId: created.org.id,
        planId: free!.id,
        planVersionId: version!.id,
        status: "active",
        lastEventAt: null,
        currentPeriodStart: day(1),
        currentPeriodEnd: day(60),
      })
      .returning()
    await recomputeEntitlements(db, created.org.id, { cause: "fallback-plan test" })

    expect(
      await transitionSubscription(
        db,
        onFree!.id,
        { type: "cancel_requested", at: day(40) },
        { policy: { graceDays: 7 } }
      )
    ).toMatchObject({ ok: true, status: "canceling" })

    // Nothing above the fallback plan is being taken away, so there is nothing to restrict.
    expect(
      await transitionSubscription(
        db,
        onFree!.id,
        { type: "period_ended", at: day(70) },
        { policy: { graceDays: 7 } }
      )
    ).toMatchObject({ ok: true, status: "canceled", accessState: "full" })

    expect(
      (await getEntitlementSnapshot(db, created.org.id)).accessState
    ).toBe("full")
  })
})
