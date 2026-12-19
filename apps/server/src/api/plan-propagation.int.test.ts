import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS } from "@avuny/contracts/modules"
import {
  applyPendingAtRenewal,
  createDraft,
  getEntitlementSnapshot,
  previewImpact,
  publishDraft,
  removeDraftEntries,
  setDraftEntries,
} from "@avuny/entitlements"
import { planVersions, plans, subscriptions } from "@avuny/db"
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

/** Q20: additions reach subscribers at once, removals wait for renewal unless applied now. */
describe("plan change propagation (real database)", () => {
  let db: typeof import("./db.js").db
  let orgId: string
  let planId: string
  let subId: string

  const sub = async () =>
    (
      await db.select().from(subscriptions).where(eq(subscriptions.id, subId))
    )[0]!
  const versionNumber = async (id: string | null) =>
    id
      ? (
          await db.select().from(planVersions).where(eq(planVersions.id, id))
        )[0]!.version
      : null
  const purchasing = async () =>
    (await getEntitlementSnapshot(db, orgId)).modules.purchasing.entitled

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    orgId = (await createUserWithOrganization(app.app)).org.id
    const [plan] = await db
      .insert(plans)
      .values({
        code: `prop_${Date.now()}`,
        name: "Propagation test",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    planId = plan!.id
    await createDraft(db, planId)
    await setDraftEntries(db, planId, [
      { key: "module.inventory", value: true },
      { key: "module.purchasing", value: true },
    ])
    await publishDraft(db, planId, { moduleDependsOn })
    // The creation path now subscribes every new organisation on the shipped default (#1736), so
    // this test replaces that subscription rather than adding a second live one: one live
    // subscription per organisation is a database invariant (subscriptions_org_live_uidx).
    await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
    const [s] = await db
      .insert(subscriptions)
      .values({ orgId, planId, status: "active" })
      .returning()
    subId = s!.id
  })

  it("holds a removal until renewal and keeps the module meanwhile", async () => {
    await createDraft(db, planId)
    await removeDraftEntries(db, planId, ["module.purchasing"])
    const preview = await previewImpact(db, planId)
    expect(preview).toMatchObject({ subscribers: 1, losing: 1, gainOnly: 0 })
    expect(preview!.changes.map((c) => `${c.kind}:${c.key}`)).toEqual([
      "loss:module.purchasing",
    ])

    const r = await publishDraft(db, planId, { moduleDependsOn })
    expect(r.propagation).toEqual({ movedNow: 0, waitingForRenewal: 1 })
    const s = await sub()
    expect(await versionNumber(s.planVersionId)).toBe(1)
    expect(await versionNumber(s.pendingPlanVersionId)).toBe(2)
    expect(await purchasing()).toBe(true)
  })

  it("moves to the pending version at renewal", async () => {
    expect(await applyPendingAtRenewal(db, subId)).toBe(true)
    const s = await sub()
    expect(await versionNumber(s.planVersionId)).toBe(2)
    expect(s.pendingPlanVersionId).toBeNull()
    expect(await purchasing()).toBe(false)
    expect(await applyPendingAtRenewal(db, subId)).toBe(false)
  })

  it("applies an addition at once", async () => {
    await createDraft(db, planId)
    await setDraftEntries(db, planId, [
      { key: "module.purchasing", value: true },
    ])
    const r = await publishDraft(db, planId, { moduleDependsOn })
    expect(r.propagation).toEqual({ movedNow: 1, waitingForRenewal: 0 })
    expect(await versionNumber((await sub()).planVersionId)).toBe(3)
    expect(await purchasing()).toBe(true)
  })

  it("applies a removal at once when asked (apply now)", async () => {
    await createDraft(db, planId)
    await removeDraftEntries(db, planId, ["module.purchasing"])
    const r = await publishDraft(db, planId, {
      moduleDependsOn,
      applyNow: true,
    })
    expect(r.propagation).toEqual({ movedNow: 1, waitingForRenewal: 0 })
    const s = await sub()
    expect(await versionNumber(s.planVersionId)).toBe(4)
    expect(s.pendingPlanVersionId).toBeNull()
    expect(await purchasing()).toBe(false)
  })
})
