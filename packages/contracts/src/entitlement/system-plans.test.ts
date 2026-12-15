import { describe, expect, it } from "vitest"
import { PRODUCT_MODULES } from "../modules/product-modules.js"
import { PLAN_CODE_PATTERN } from "./constants.js"
import { EntitlementKeySchema } from "./schemas.js"
import { ENTITLEMENT_FEATURE_CATALOG } from "./catalog.js"
import {
  CRM_HR_MODULES,
  STARTER_FEATURES,
  STARTER_MODULES,
  SYSTEM_PLAN_CODES,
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

  it("retires the free tier and names Pro as the new-organization default (#1096)", () => {
    // No free tier (owner decision 2026-12-08, plan SPEC 5.4). The row stays for the subscriptions
    // and invoices that point at it, but it is not a system plan code, it is not offered, and it is
    // not what a new organization lands on.
    expect(SYSTEM_PLAN_CODES).not.toContain("free")
    const free = SYSTEM_PLANS.find((p) => p.code === "free")!
    expect(free.isPublic).toBe(false)
    expect(free.isPurchasable).toBe(false)
    expect(free.isDefaultForNewOrgs).toBeFalsy()

    // Exactly one plan is the default for a new organization, and it carries the trial length.
    const flagged = SYSTEM_PLANS.filter((p) => p.isDefaultForNewOrgs)
    expect(flagged.map((p) => p.code)).toEqual(["pro"])
    expect(flagged[0]!.trialDays).toBeGreaterThan(0)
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
    expect(
      ENTITLEMENT_FEATURE_CATALOG.some((f) => f.key === "feature.custom_roles")
    ).toBe(true)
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

  it("backfills the same CRM and HR modules into Pro and Max", () => {
    expect(STARTER_MODULES.map((m) => m.key).sort()).toEqual(
      CRM_HR_MODULES.map((m) => `module.${m}`).sort()
    )
    for (const m of STARTER_MODULES) expect(m.plans).toEqual(["pro", "max"])
  })
})
