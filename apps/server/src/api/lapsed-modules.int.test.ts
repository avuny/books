import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { getEntitlementSnapshot, runLifecycleSweep } from "@avuny/entitlements"
import { plans, subscriptions } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  setModuleOverride,
  type TestApp,
} from "./test-support/index.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))

/**
 * #1973, found by story #1094's journey: a lapsed trial keeps the API's reads open (#1087 proves
 * that directly) but loses its modules, so the screens that would show the data answer "not in an
 * app mode" before any request is made. The customer can neither see nor export what they still
 * own, which is the one thing the read-only rule says must not happen.
 *
 * This test states the rule, not today's behaviour: a module the organization had while the trial
 * ran stays **readable** after the lapse, and the wind-down is not marked done, so a renewal
 * restores it without a re-grant. It is expected to be red until the fix lands; the assertion is
 * written as a whole-object comparison so a red run reports the actual state beside the expected
 * one instead of only naming a property.
 */
describe("a lapsed trial keeps the modules its screens need (#1973)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
  })

  it("a module that was enabled when the trial ran is still readable after it ends", async () => {
    const { org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.sales", true, "lapsed-modules test")

    const before = await getEntitlementSnapshot(db, org.id)
    expect(before.modules.sales.state).toBe("enabled")

    // End the trial the way the sweep does: a trialing subscription already past its end date.
    const [plan] = await db
      .insert(plans)
      .values({
        code: `lapsed_modules_${Date.now()}`,
        name: "Lapsed modules",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    // One live subscription per organization is a database invariant, so the shipped one is replaced.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, org.id))
    await db.insert(subscriptions).values({
      orgId: org.id,
      planId: plan!.id,
      status: "trialing",
      trialEndsAt: day(10),
    })

    const sweep = await runLifecycleSweep(db, day(15))
    expect(sweep.errors).toEqual([])

    const after = await getEntitlementSnapshot(db, org.id)
    // The rule, as readability rather than as one literal state: a module the organization had is
    // readable when it is either still enabled or winding down, and never locked, off or blocked by
    // a dependency that itself went quiet. One comparison, so a red run prints actual beside expected.
    const readable = (state: string) => state === "enabled" || state === "winding_down"
    expect({
      accessState: after.accessState,
      inventory: after.modules.inventory.state,
      salesReadable: readable(after.modules.sales.state),
    }).toEqual({
      accessState: "restricted",
      inventory: "winding_down",
      salesReadable: true,
    })
  })
})
