import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  getEntitlementSnapshot,
  transitionSubscription,
} from "@avuny/entitlements"
import { plans, subscriptions } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))

/** S5-01: lifecycle events persist, derive the access state and bump the snapshot (R5). */
describe("subscription lifecycle (real database)", () => {
  let db: typeof import("./db.js").db
  let orgId: string
  let subId: string

  const sub = async () =>
    (
      await db.select().from(subscriptions).where(eq(subscriptions.id, subId))
    )[0]!
  const access = async () =>
    (await getEntitlementSnapshot(db, orgId)).accessState

  beforeAll(async () => {
    const app = await createTestApp()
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
})
