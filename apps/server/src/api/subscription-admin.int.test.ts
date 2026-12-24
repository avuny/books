import { beforeAll, describe, expect, it } from "vitest"
import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS } from "@avuny/contracts/modules"
import {
  assignPlanByAdmin,
  createDraft,
  extendTrial,
  getEntitlementSnapshot,
  publishDraft,
  removeOverride,
  setDraftEntries,
  setOverride,
  startSubscription,
} from "@avuny/entitlements"
import { and, eq, inArray } from "drizzle-orm"
import { SUBSCRIPTION_LIVE_STATUSES } from "@avuny/contracts/entitlement"
import { organizations, plans, subscriptions } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const moduleDependsOn = Object.fromEntries(
  PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable).map((k) => [
    `module.${k}`,
    PRODUCT_MODULES[k].dependsOn
      .filter((d) => d !== "core")
      .map((d) => `module.${d}`),
  ])
)

/** S5-03: back office actions change the snapshot with a recorded reason. */
describe("subscription back office (real database)", () => {
  let db: typeof import("./db.js").db
  let orgId: string
  let proId: string
  let basicId: string

  const makePlan = async (
    code: string,
    trialDays: number,
    modules: string[]
  ) => {
    const [p] = await db
      .insert(plans)
      .values({
        code: `${code}_${Date.now()}`,
        name: code,
        tier: 1,
        isPublic: false,
        isPurchasable: false,
        trialDays,
      })
      .returning()
    await createDraft(db, p!.id)
    await setDraftEntries(
      db,
      p!.id,
      modules.map((key) => ({ key, value: true }))
    )
    await publishDraft(db, p!.id, { moduleDependsOn })
    return p!.id
  }
  const purchasing = async () =>
    (await getEntitlementSnapshot(db, orgId)).modules.purchasing.entitled

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    orgId = (await createUserWithOrganization(app.app)).org.id
    proId = await makePlan("pro", 14, ["module.inventory", "module.purchasing"])
    basicId = await makePlan("basic", 0, ["module.inventory"])
  })

  it("assigns a plan by hand and replaces it later", async () => {
    expect(
      await assignPlanByAdmin(db, { orgId, planId: proId, reason: "pilot" })
    ).toMatchObject({ ok: true, status: "created" })
    expect(await purchasing()).toBe(true)
    expect(
      await assignPlanByAdmin(db, { orgId, planId: proId, reason: "again" })
    ).toMatchObject({ ok: false, code: "ALREADY_ON_PLAN" })
    expect(
      await assignPlanByAdmin(db, {
        orgId,
        planId: basicId,
        reason: "downgrade",
      })
    ).toMatchObject({ ok: true })
    expect(await purchasing()).toBe(false)
  })

  it("grants and removes an override with a reason", async () => {
    expect(
      await setOverride(db, {
        orgId,
        key: "module.purchasing",
        value: true,
        reason: "support case",
      })
    ).toEqual({ ok: true })
    expect(await purchasing()).toBe(true)
    expect(
      await setOverride(db, {
        orgId,
        key: "module.nope",
        value: true,
        reason: "x",
      })
    ).toMatchObject({ ok: false, code: "ENTITLEMENT_KEY_UNKNOWN" })
    expect(
      await setOverride(db, {
        orgId,
        key: "module.purchasing",
        value: true,
        reason: " ",
      })
    ).toMatchObject({ ok: false, code: "OVERRIDE_REASON_INVALID" })
    expect(
      await removeOverride(db, {
        orgId,
        key: "module.purchasing",
        reason: "done",
      })
    ).toEqual({ ok: true })
    expect(await purchasing()).toBe(false)
    expect(
      await removeOverride(db, {
        orgId,
        key: "module.purchasing",
        reason: "done",
      })
    ).toMatchObject({ ok: false, code: "OVERRIDE_NOT_FOUND" })
  })

  it("extends a running trial only", async () => {
    // A new organization starts on a Pro trial since #1919, so "no trial" is stated here rather than
    // inherited: this organization's subscription is cleared first.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
    expect(
      await extendTrial(db, { orgId, days: 3, reason: "needs more time" })
    ).toMatchObject({ ok: false, code: "NO_TRIAL" })
    const { orgId: other } = await freshOrg()
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test clears the one creation
    // made before starting its own at a fixed `now`.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, other))
    // Creation already spent this organization's one trial (#1919 starts every new organization on
    // a Pro trial), and a second trial is refused (Q11), so the marker is cleared with the
    // subscription: this test is about extending a running trial, not about eligibility.
    await db
      .update(organizations)
      .set({ trialUsedAt: null })
      .where(eq(organizations.id, other))
    const r = await startSubscription(db, {
      orgId: other,
      planId: proId,
      now: new Date("2026-11-01T00:00:00Z"),
    })
    expect(r).toMatchObject({ ok: true, status: "trialing" })
    const e = await extendTrial(db, {
      orgId: other,
      days: 3,
      reason: "needs more time",
      now: new Date("2026-11-02T00:00:00Z"),
    })
    expect(e.ok && e.trialEndsAt).toEqual(new Date("2026-11-18T00:00:00Z"))
  })

  it("validates in the service, not only on the route (#204)", async () => {
    const { orgId: o } = await freshOrg()
    for (const days of [0, 91, 1.5]) {
      expect(
        await extendTrial(db, { orgId: o, days, reason: "x" })
      ).toMatchObject({ ok: false, code: "DAYS_INVALID" })
    }
    expect(
      await extendTrial(db, { orgId: o, days: 3, reason: "  " })
    ).toMatchObject({ ok: false, code: "REASON_INVALID" })
    expect(
      await assignPlanByAdmin(db, { orgId: o, planId: proId, reason: "" })
    ).toMatchObject({ ok: false, code: "REASON_INVALID" })
    expect(
      await removeOverride(db, {
        orgId: o,
        key: "module.purchasing",
        reason: "",
      })
    ).toMatchObject({ ok: false, code: "OVERRIDE_REASON_INVALID" })
  })

  it("checks override value against the key and refuses a past expiry (#204)", async () => {
    const { orgId: o } = await freshOrg()
    expect(
      await setOverride(db, {
        orgId: o,
        key: "module.purchasing",
        value: 5,
        reason: "x",
      })
    ).toMatchObject({ ok: false, code: "OVERRIDE_VALUE_INVALID" })
    expect(
      await setOverride(db, {
        orgId: o,
        key: "limit.users",
        value: true,
        reason: "x",
      })
    ).toMatchObject({ ok: false, code: "OVERRIDE_VALUE_INVALID" })
    expect(
      await setOverride(db, {
        orgId: o,
        key: "limit.users",
        value: -5,
        reason: "x",
      })
    ).toMatchObject({ ok: false, code: "OVERRIDE_VALUE_INVALID" })
    expect(
      await setOverride(db, {
        orgId: o,
        key: "limit.users",
        value: 7,
        reason: "x",
        expiresAt: new Date("2020-01-01T00:00:00Z"),
      })
    ).toMatchObject({ ok: false, code: "OVERRIDE_EXPIRED" })
    expect(
      await setOverride(db, {
        orgId: o,
        key: "limit.users",
        value: 7,
        reason: "x",
      })
    ).toEqual({ ok: true })
  })

  it("two concurrent assigns end with one live subscription (#204)", async () => {
    const { orgId: o } = await freshOrg()
    await assignPlanByAdmin(db, { orgId: o, planId: basicId, reason: "start" })
    await Promise.all([
      db.transaction((tx) =>
        assignPlanByAdmin(tx, { orgId: o, planId: proId, reason: "a" })
      ),
      db.transaction((tx) =>
        assignPlanByAdmin(tx, { orgId: o, planId: proId, reason: "b" })
      ),
    ])
    const live = await db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.orgId, o),
          inArray(subscriptions.status, [...SUBSCRIPTION_LIVE_STATUSES])
        )
      )
    expect(live).toHaveLength(1)
  })

  async function freshOrg() {
    const app = await createTestApp()
    return { orgId: (await createUserWithOrganization(app.app)).org.id }
  }
})
