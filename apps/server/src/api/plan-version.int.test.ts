import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS } from "@avuny/contracts/modules"
import {
  PlanVersionError,
  createDraft,
  publishDraft,
  removeDraftEntries,
  rollbackToVersion,
  setDraftEntries,
  validateDraft,
} from "@avuny/entitlements"
import { planEntitlements, planPrices, planVersions, plans } from "@avuny/db"
import { createTestApp } from "./test-support/index.js"

const moduleDependsOn = Object.fromEntries(
  PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable).map((k) => [
    `module.${k}`,
    PRODUCT_MODULES[k].dependsOn
      .filter((d) => d !== "core")
      .map((d) => `module.${d}`),
  ])
)

/** Plan versions on a real database (A2-02, Q20, PA-R8 to PA-R10). */
describe("plan versions (real database)", () => {
  let db: typeof import("./db.js").db
  let planId: string

  beforeAll(async () => {
    await createTestApp()
    db = (await import("./db.js")).db
    const [plan] = await db
      .insert(plans)
      .values({
        code: `ver_test_${Date.now()}`,
        name: "Version test",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    planId = plan!.id
  })

  const entriesOf = async (versionId: string) =>
    (
      await db
        .select()
        .from(planEntitlements)
        .where(eq(planEntitlements.planVersionId, versionId))
    )
      .map((e) => `${e.key}=${String(e.value)}`)
      .sort()

  it("publishes a first version from an empty draft", async () => {
    const { version } = await createDraft(db, planId)
    expect(version).toBe(1)
    await setDraftEntries(db, planId, [
      { key: "module.inventory", value: true },
    ])
    const published = await publishDraft(db, planId, {
      moduleDependsOn,
      reason: "first",
    })
    expect(published.version).toBe(1)
    expect(published.supersededVersionId).toBeNull()
  })

  it("refuses a second draft while one is open, and rejects an invalid draft", async () => {
    await createDraft(db, planId)
    await expect(createDraft(db, planId)).rejects.toMatchObject({
      code: "DRAFT_EXISTS",
    })
    await setDraftEntries(db, planId, [
      { key: "module.purchasing", value: true },
      { key: "module.nope", value: true },
    ])
    await removeDraftEntries(db, planId, [])
    const issues = await validateDraft(db, planId, moduleDependsOn)
    expect(issues.map((i) => i.code).sort()).toEqual(["KEY_UNKNOWN"])
    // inventory was copied from version 1, so purchasing's dependency holds
    await removeDraftEntries(db, planId, ["module.nope"])
    expect(await validateDraft(db, planId, moduleDependsOn)).toEqual([])
    await removeDraftEntries(db, planId, ["module.inventory"])
    const broken = await validateDraft(db, planId, moduleDependsOn)
    expect(broken.map((i) => i.code)).toEqual(["DEPENDENCY_MISSING"])
    await expect(
      publishDraft(db, planId, { moduleDependsOn })
    ).rejects.toBeInstanceOf(PlanVersionError)
  })

  it("publishes version 2, supersedes version 1, keeps the history", async () => {
    await setDraftEntries(db, planId, [
      { key: "module.inventory", value: true },
    ])
    const v2 = await publishDraft(db, planId, {
      moduleDependsOn,
      reason: "add purchasing",
    })
    expect(v2.version).toBe(2)
    const versions = await db
      .select()
      .from(planVersions)
      .where(eq(planVersions.planId, planId))
    expect(versions.map((v) => `${v.version}:${v.status}`).sort()).toEqual([
      "1:superseded",
      "2:published",
    ])
    expect(await entriesOf(v2.versionId)).toEqual([
      "module.inventory=true",
      "module.purchasing=true",
    ])
  })

  it("rolls back by publishing the old version again as a new one", async () => {
    const v3 = await rollbackToVersion(db, planId, 1, { moduleDependsOn })
    expect(v3.version).toBe(3)
    expect(await entriesOf(v3.versionId)).toEqual(["module.inventory=true"])
    const [current] = await db
      .select()
      .from(planVersions)
      .where(
        and(
          eq(planVersions.planId, planId),
          eq(planVersions.status, "published")
        )
      )
    expect(current?.version).toBe(3)
  })

  it("needs an active price when the plan is purchasable (PA-R10)", async () => {
    await db
      .update(plans)
      .set({ isPublic: true, isPurchasable: true })
      .where(eq(plans.id, planId))
    await createDraft(db, planId)
    expect(
      (await validateDraft(db, planId, moduleDependsOn)).map((i) => i.code)
    ).toEqual(["PRICE_REQUIRED"])
    const [draft] = await db
      .select()
      .from(planVersions)
      .where(
        and(eq(planVersions.planId, planId), eq(planVersions.status, "draft"))
      )
    await db
      .insert(planPrices)
      .values({
        planVersionId: draft!.id,
        currency: "EGP",
        interval: "monthly",
        amountMinor: 10000,
      })
    expect(await validateDraft(db, planId, moduleDependsOn)).toEqual([])
  })
})
