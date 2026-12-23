import { describe, expect, it } from "vitest"
import { PRODUCT_MODULES } from "../modules/product-modules.js"
import { PLAN_CODE_PATTERN } from "./constants.js"
import { EntitlementKeySchema } from "./schemas.js"
import { ENTITLEMENT_FEATURE_CATALOG } from "./catalog.js"
import {
  CRM_HR_MODULES,
  FALLBACK_PLAN_CODE,
  NEW_ORG_PLAN_CODE,
  PLAN_CODE_CLASS,
  SELLABLE_PLAN_CODES,
  STARTER_FEATURES,
  SYSTEM_PLAN_CODES,
  isSellablePlanCode,
  planStarterModuleGrants,
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "./system-plans.js"

describe("system plans", () => {
  it("have unique valid codes and increasing tiers", () => {
    const codes = SYSTEM_PLANS.map((p) => p.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const c of codes) expect(c).toMatch(PLAN_CODE_PATTERN)
    const tiers = SYSTEM_PLANS.map((p) => p.tier)
    expect([...tiers].sort((a, b) => a - b)).toEqual(tiers)
  })

  it("seed only valid catalog keys (R6) and never list core", () => {
    for (const plan of SYSTEM_PLANS) {
      expect(plan.modules).not.toContain("core")
      for (const e of systemPlanEntitlements(plan)) {
        expect(EntitlementKeySchema.safeParse(e.key).success).toBe(true)
        expect(typeof e.value).toBe("boolean")
      }
    }
  })

  it("every included module has its hard dependencies included (dependency closure)", () => {
    for (const plan of SYSTEM_PLANS) {
      const included = new Set<string>(
        systemPlanEntitlements(plan)
          .filter((e) => e.value)
          .map((e) => e.key)
      )
      for (const m of included) {
        const spec = PRODUCT_MODULES[m.slice(7) as keyof typeof PRODUCT_MODULES]
        for (const dep of spec.dependsOn) {
          if (dep === "core") continue
          expect(
            included.has(`module.${dep}`),
            `${plan.code}: ${m} needs module.${dep}`
          ).toBe(true)
        }
      }
    }
  })

  it("legacy is hidden, not purchasable, and has every switchable module", () => {
    const legacy = SYSTEM_PLANS.find((p) => p.code === "legacy")!
    expect(legacy.isPublic).toBe(false)
    expect(legacy.isPurchasable).toBe(false)
    const switchable = Object.entries(PRODUCT_MODULES)
      .filter(([, s]) => s.switchable)
      .map(([k]) => `module.${k}`)
    expect(
      systemPlanEntitlements(legacy)
        .filter((e) => e.value)
        .map((e) => e.key)
        .sort()
    ).toEqual(switchable.sort())
  })

  it("the ladder only grows: each plan includes what the one below it has", () => {
    const ladder = SYSTEM_PLANS.filter((p) => p.code !== "legacy").sort(
      (a, b) => a.tier - b.tier
    )
    for (let i = 1; i < ladder.length; i++) {
      const below = new Set(ladder[i - 1]!.modules)
      for (const m of below) expect(ladder[i]!.modules).toContain(m)
    }
  })

  it("seeds the free plan retired: hidden from plan selection and not purchasable (#1096)", () => {
    const free = SYSTEM_PLANS.find((p) => p.code === "free")!
    // No free tier (owner decision 2026-12-08, plan SPEC 5.4): the row is retired in place, so it ships
    // hidden and unpurchasable but stays in the catalog and keeps its entitlements for the rows that
    // already point at it. Removing it from the catalog is the data-migration half, held with #1096.
    expect(free.isPublic).toBe(false)
    expect(free.isPurchasable).toBe(false)
    expect(systemPlanEntitlements(free).some((e) => e.value)).toBe(true)
  })

  it("only hidden plans are unpurchasable among public ones except Free", () => {
    for (const p of SYSTEM_PLANS) {
      if (p.isPurchasable) expect(p.isPublic).toBe(true)
    }
  })

  it("gives custom roles to Pro, Max and Legacy only, and the key is in the catalog", () => {
    const row = STARTER_FEATURES.find((f) => f.key === "feature.custom_roles")!
    expect(row.value).toBe(true)
    expect([...row.plans!].sort()).toEqual(["legacy", "max", "pro"])
    expect(ENTITLEMENT_FEATURE_CATALOG.some((f) => f.key === "feature.custom_roles")).toBe(true)
  })

  it("includes CRM and HR on Pro, Max and Legacy, not on Free", () => {
    expect(CRM_HR_MODULES).toContain("crm")
    expect(CRM_HR_MODULES).toContain("hr_core")
    expect(CRM_HR_MODULES).toContain("hr_leave")
    for (const plan of SYSTEM_PLANS) {
      const on = systemPlanEntitlements(plan).filter((e) => e.value)
      const keys = on.map((e) => e.key)
      for (const m of CRM_HR_MODULES) {
        expect(keys.includes(`module.${m}`), `${plan.code} ${m}`).toBe(
          plan.code !== "free"
        )
      }
    }
  })

  it("backfills exactly the modules each plan lists, all true (#1792)", () => {
    for (const plan of SYSTEM_PLANS) {
      const grants = planStarterModuleGrants(plan)
      expect(grants.map((g) => g.key).sort()).toEqual(
        plan.modules.map((m) => `module.${m}`).sort()
      )
      for (const g of grants) expect(g.value).toBe(true)
      // The module the hand-listed backfill never reached: every plan lists tax, so every plan's
      // version must carry it.
      expect(grants.map((g) => g.key)).toContain("module.tax")
    }
  })
})

describe("sellable and legacy plan codes (#1096 option (c))", () => {
  it("offers exactly pro and max for sale", () => {
    expect([...SELLABLE_PLAN_CODES]).toEqual(["pro", "max"])
  })

  it("keeps the starting plan sellable and the fallback out of the sellable set", () => {
    expect(isSellablePlanCode(NEW_ORG_PLAN_CODE)).toBe(true)
    expect(isSellablePlanCode(FALLBACK_PLAN_CODE)).toBe(false)
  })

  it("classifies every system code exactly once", () => {
    expect(Object.keys(PLAN_CODE_CLASS).sort()).toEqual(
      [...SYSTEM_PLAN_CODES].sort()
    )
    for (const code of SYSTEM_PLAN_CODES) {
      expect(PLAN_CODE_CLASS[code]).toMatch(/^(sellable|legacy)$/)
    }
  })

  it("agrees with every seeded row's own public and purchasable flags", () => {
    for (const plan of SYSTEM_PLANS) {
      const sellable = isSellablePlanCode(plan.code)
      expect(plan.isPublic, plan.code).toBe(sellable)
      expect(plan.isPurchasable, plan.code).toBe(sellable)
    }
  })
})
