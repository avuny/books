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
import { plans } from "@avuny/db"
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
    expect(
      await extendTrial(db, { orgId, days: 3, reason: "needs more time" })
    ).toMatchObject({ ok: false, code: "NO_TRIAL" })
    const { orgId: other } = await freshOrg()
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

  async function freshOrg() {
    const app = await createTestApp()
    return { orgId: (await createUserWithOrganization(app.app)).org.id }
  }
})
