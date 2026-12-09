import { beforeAll, describe, expect, it } from "vitest"
import { eq, sql } from "drizzle-orm"
import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS } from "@avuny/contracts/modules"
import {
  createDraft,
  previewPlanChange,
  publishDraft,
  setDraftEntries,
  startSubscription,
  transitionSubscription,
} from "@avuny/entitlements"
import { organizations, plans, subscriptions } from "@avuny/db"
import {
  createOrganization,
  createTestApp,
  createUserWithOrganization,
  type TestUser,
} from "./test-support/index.js"

const moduleDependsOn = Object.fromEntries(
  PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable).map((k) => [
    `module.${k}`,
    PRODUCT_MODULES[k].dependsOn
      .filter((d) => d !== "core")
      .map((d) => `module.${d}`),
  ])
)

/** S5-02: one trial per organization (R21) and the plan change preview (R17). */
describe("subscription start and trials (real database)", () => {
  let db: typeof import("./db.js").db
  let orgId: string
  let ownerUser: TestUser
  let appRef: Awaited<ReturnType<typeof createTestApp>>
  let proId: string
  let freeId: string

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

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    appRef = app
    const made = await createUserWithOrganization(app.app)
    orgId = made.org.id
    ownerUser = made.owner
    proId = await makePlan("pro", 14, ["module.inventory", "module.purchasing"])
    freeId = await makePlan("free", 0, ["module.inventory"])
  })

  it("starts a trial once, then not again", async () => {
    const now = new Date("2026-11-01T00:00:00Z")
    const r = await startSubscription(db, { orgId, planId: proId, now })
    expect(r).toMatchObject({ ok: true, status: "trialing" })
    expect(r.ok && r.trialEndsAt).toEqual(new Date("2026-11-15T00:00:00Z"))
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, orgId))
    expect(org!.trialUsedAt).toEqual(now)

    expect(
      await startSubscription(db, { orgId, planId: proId, now })
    ).toMatchObject({
      ok: false,
      code: "ALREADY_SUBSCRIBED",
    })
    if (r.ok)
      await transitionSubscription(db, r.subscriptionId, {
        type: "trial_ended",
        at: new Date("2026-11-15T00:00:00Z"),
      })
    const again = await startSubscription(db, {
      orgId,
      planId: proId,
      now: new Date("2026-12-01T00:00:00Z"),
    })
    expect(again).toMatchObject({
      ok: true,
      status: "created",
      trialEndsAt: null,
    })
  })

  it("gives no trial to a second organization of the same owner (Q11), but does to another owner", async () => {
    const second = await createOrganization(ownerUser)
    const r = await startSubscription(db, {
      orgId: second.id,
      planId: proId,
      now: new Date("2026-11-02T00:00:00Z"),
    })
    expect(r).toMatchObject({ ok: true, status: "created", trialEndsAt: null })
    const other = (await createUserWithOrganization(appRef.app)).org.id
    const r2 = await startSubscription(db, {
      orgId: other,
      planId: proId,
      now: new Date("2026-11-02T00:00:00Z"),
    })
    expect(r2).toMatchObject({ ok: true, status: "trialing" })
  })

  it("previews what a move to a smaller plan would lose", async () => {
    const live = await startSubscriptionId()
    const preview = await previewPlanChange(db, live, freeId, orgId)
    expect(preview!.hasLoss).toBe(true)
    expect(preview!.losses.map((c) => c.key)).toEqual(["module.purchasing"])
  })

  async function startSubscriptionId() {
    const { subscriptions } = await import("@avuny/db")
    const [s] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, orgId))
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, orgId))
    return (rows.find((r) => r.status === "created") ?? s)!.id
  }

  it("rejects an unpublished or unknown plan", async () => {
    expect(
      await startSubscription(db, {
        orgId,
        planId: "00000000-0000-4000-8000-000000000000",
      })
    ).toMatchObject({ ok: false, code: "PLAN_NOT_FOUND" })
  })

  it("leaves nothing behind when the start fails halfway on a bare connection (#860)", async () => {
    const other = (await createUserWithOrganization(appRef.app)).org.id
    const fn = `fail_trial_${other.replaceAll("-", "")}`
    // The trial transition updates the new subscription row. Make that update throw for this
    // organization only, so the failure lands after the insert and before the commit.
    await db.execute(
      sql.raw(
        `CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced failure'; END $$`
      )
    )
    await db.execute(
      sql.raw(
        `CREATE TRIGGER ${fn} BEFORE UPDATE ON subscriptions FOR EACH ROW WHEN (NEW.org_id = '${other}') EXECUTE FUNCTION ${fn}()`
      )
    )
    try {
      await expect(
        startSubscription(db, {
          orgId: other,
          planId: proId,
          now: new Date("2026-11-03T00:00:00Z"),
        })
      ).rejects.toThrow()
    } finally {
      await db.execute(sql.raw(`DROP TRIGGER ${fn} ON subscriptions`))
      await db.execute(sql.raw(`DROP FUNCTION ${fn}()`))
    }
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, other))
    expect(rows).toEqual([])
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, other))
    expect(org!.trialUsedAt).toBeNull()
    // And the organization can still start normally afterwards, trial intact.
    expect(
      await startSubscription(db, {
        orgId: other,
        planId: proId,
        now: new Date("2026-11-03T00:00:00Z"),
      })
    ).toMatchObject({ ok: true, status: "trialing" })
  })
})
