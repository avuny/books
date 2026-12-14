import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  ENTITLEMENT_FEATURE_CATALOG,
  ENTITLEMENT_LIMIT_CATALOG,
  ENTITLEMENT_MODULE_CATALOG,
} from "@avuny/contracts/entitlement"
import { syncCatalog } from "@avuny/entitlements"
import { catalogFeatures, catalogModules } from "@avuny/db"
import { createTestApp } from "./test-support/index.js"

describe("syncCatalog (real database)", () => {
  let db: typeof import("./db.js").db
  beforeAll(async () => {
    await createTestApp()
    db = (await import("./db.js")).db
  })

  it("seeds every switchable product module", async () => {
    const rows = await db.select().from(catalogModules)
    expect(rows.map((r) => r.key).sort()).toEqual(
      ENTITLEMENT_MODULE_CATALOG.map((m) => m.key).sort()
    )
    expect(rows.every((r) => r.isActive)).toBe(true)
  })

  it("never overwrites admin display edits, and is idempotent", async () => {
    await db
      .update(catalogModules)
      .set({
        label: "Sell",
        description: "edited",
        sort: 999,
        showLocked: true,
      })
      .where(eq(catalogModules.key, "module.sales"))
    const summary = await syncCatalog(db, {
      modules: ENTITLEMENT_MODULE_CATALOG,
      features: ENTITLEMENT_FEATURE_CATALOG,
      limits: ENTITLEMENT_LIMIT_CATALOG,
    })
    expect(summary).toEqual({
      inserted: 0,
      updated: 0,
      deactivated: 0,
      reactivated: 0,
    })
    const [row] = await db
      .select()
      .from(catalogModules)
      .where(eq(catalogModules.key, "module.sales"))
    expect(row).toMatchObject({
      label: "Sell",
      description: "edited",
      sort: 999,
      showLocked: true,
    })
  })

  it("keeps a key that code dropped, switched off, and reactivates it when it returns", async () => {
    const without = ENTITLEMENT_MODULE_CATALOG.filter(
      (m) => m.key !== "module.assembly"
    )
    const dropped = await syncCatalog(db, {
      modules: without,
      features: ENTITLEMENT_FEATURE_CATALOG,
      limits: ENTITLEMENT_LIMIT_CATALOG,
    })
    expect(dropped.deactivated).toBe(1)
    const [off] = await db
      .select()
      .from(catalogModules)
      .where(eq(catalogModules.key, "module.assembly"))
    expect(off?.isActive).toBe(false)
    const back = await syncCatalog(db, {
      modules: ENTITLEMENT_MODULE_CATALOG,
      features: ENTITLEMENT_FEATURE_CATALOG,
      limits: ENTITLEMENT_LIMIT_CATALOG,
    })
    expect(back.reactivated).toBe(1)
  })

  it("adds a feature with its defaults and updates only structural columns", async () => {
    const feature = {
      key: "feature.test_level",
      label: "Test level",
      valueType: "enum" as const,
      enumValues: ["basic", "full"],
      defaultValue: "basic",
      enforcedBy: null,
      sort: 10,
    }
    expect(
      (
        await syncCatalog(db, {
          modules: ENTITLEMENT_MODULE_CATALOG,
          features: [...ENTITLEMENT_FEATURE_CATALOG, feature],
          limits: ENTITLEMENT_LIMIT_CATALOG,
        })
      ).inserted
    ).toBe(1)
    await db
      .update(catalogFeatures)
      .set({ label: "Edited" })
      .where(eq(catalogFeatures.key, feature.key))
    await syncCatalog(db, {
      modules: ENTITLEMENT_MODULE_CATALOG,
      features: [
        ...ENTITLEMENT_FEATURE_CATALOG,
        {
          ...feature,
          enumValues: ["basic", "plus", "full"],
          enforcedBy: "accounting routes",
        },
      ],
      limits: ENTITLEMENT_LIMIT_CATALOG,
    })
    const [row] = await db
      .select()
      .from(catalogFeatures)
      .where(eq(catalogFeatures.key, feature.key))
    expect(row).toMatchObject({
      label: "Edited",
      enforcedBy: "accounting routes",
    })
    expect(row?.enumValues).toEqual(["basic", "plus", "full"])
    // remove the test feature again so other tests see an empty feature catalog
    await syncCatalog(db, {
      modules: ENTITLEMENT_MODULE_CATALOG,
      features: ENTITLEMENT_FEATURE_CATALOG,
      limits: ENTITLEMENT_LIMIT_CATALOG,
    })
  })
})
