import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  getEntitlementSnapshot,
  runLifecycleSweep,
  transitionSubscription,
} from "@avuny/entitlements"
import { plans, subscriptions } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"
import { getBillingOverview } from "./modules/billing/billing.service.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))

/** S5-04: the sweep moves due subscriptions once and is safe to repeat. */
describe("lifecycle sweep (real database)", () => {
  let db: typeof import("./db.js").db
  let planId: string

  const org = async () => {
    const app = await createTestApp()
    return (await createUserWithOrganization(app.app)).org.id
  }
  const status = async (id: string) =>
    (await db.select().from(subscriptions).where(eq(subscriptions.id, id)))[0]!
      .status

  beforeAll(async () => {
    await createTestApp()
    db = (await import("./db.js")).db
    const [p] = await db
      .insert(plans)
      .values({
        code: `sweep_${Date.now()}`,
        name: "Sweep",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    planId = p!.id
  })

  it("ends due trials and cancellations, restricts after grace, and repeats safely", async () => {
    const trialOrg = await org()
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, trialOrg))
    const [trial] = await db
      .insert(subscriptions)
      .values({
        orgId: trialOrg,
        planId,
        status: "trialing",
        trialEndsAt: day(10),
      })
      .returning()
    const cancelOrg = await org()
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, cancelOrg))
    const [cancel] = await db
      .insert(subscriptions)
      .values({
        orgId: cancelOrg,
        planId,
        status: "canceling",
        currentPeriodStart: day(1),
        currentPeriodEnd: day(10),
        cancelAtPeriodEnd: true,
      })
      .returning()
    const dueOrg = await org()
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, dueOrg))
    const [due] = await db
      .insert(subscriptions)
      .values({
        orgId: dueOrg,
        planId,
        status: "active",
        currentPeriodStart: day(1),
        currentPeriodEnd: day(30),
      })
      .returning()
    await transitionSubscription(
      db,
      due!.id,
      { type: "payment_failed", at: day(5) },
      { policy: { graceDays: 7 } }
    )
    const futureOrg = await org()
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, futureOrg))
    const [future] = await db
      .insert(subscriptions)
      .values({
        orgId: futureOrg,
        planId,
        status: "trialing",
        trialEndsAt: day(25),
      })
      .returning()

    const first = await runLifecycleSweep(db, day(15))
    expect(first.errors).toEqual([])
    expect(first.trialsEnded).toBeGreaterThanOrEqual(1)
    expect(first.periodsEnded).toBeGreaterThanOrEqual(1)
    expect(await status(trial!.id)).toBe("canceled")
    expect(await status(cancel!.id)).toBe("canceled")
    expect(await status(future!.id)).toBe("trialing")
    expect(await status(due!.id)).toBe("past_due")
    expect((await getEntitlementSnapshot(db, dueOrg)).accessState).toBe(
      "restricted"
    )
    // A lapsed trial is read only rather than moved to the default plan, and the row records which
    // ending this was (#188).
    expect((await getEntitlementSnapshot(db, trialOrg)).accessState).toBe(
      "restricted"
    )
    const [lapsed] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, trial!.id))
    expect(lapsed!.trialLapsedAt).toEqual(day(15))

    // #1922: the shell's plan banner reads this overview, so a lapsed trial has to appear in it -
    // with `trialLapsedAt`, the field that separates a lapsed trial (always read only, #188) from a
    // cancelled paid plan (read only only above the default plan). Before this it returned null and
    // the banner vanished while writes were being refused.
    const overview = await getBillingOverview(db, trialOrg)
    expect(overview.success).toBe(true)
    if (overview.success)
      expect(overview.data.subscription).toMatchObject({
        status: "canceled",
        trialLapsedAt: day(15).toISOString(),
      })

    const second = await runLifecycleSweep(db, day(15))
    expect(second).toMatchObject({
      trialsEnded: 0,
      periodsEnded: 0,
      graceExpired: 0,
      errors: [],
    })
  })
})
