import { describe, expect, it } from "vitest"

import {
  PLAN_MARKETING_BULLETS_MAX,
  PLAN_MARKETING_DEFAULTS,
  PlanMarketingSchema,
} from "./plan-marketing.js"

describe("plan marketing contract", () => {
  it("accepts the blank shape, so a plan with no row opens on something editable", () => {
    expect(PlanMarketingSchema.safeParse(PLAN_MARKETING_DEFAULTS).success).toBe(
      true
    )
  })

  it("accepts a filled plan", () => {
    const parsed = PlanMarketingSchema.safeParse({
      tagline: { en: "For growing teams", ar: "للفرق النامية" },
      badge: { en: "Most popular" },
      isHighlighted: true,
      ctaLabel: { en: "Start" },
      ctaTarget: "/sign-up",
      bullets: ["module.inventory", "feature.reports"],
    })
    expect(parsed.success).toBe(true)
  })

  it("refuses a field the shape does not have", () => {
    const parsed = PlanMarketingSchema.safeParse({
      ...PLAN_MARKETING_DEFAULTS,
      price: 10,
    })
    expect(parsed.success).toBe(false)
  })

  it("refuses more bullets than the cap", () => {
    const bullets = Array.from(
      { length: PLAN_MARKETING_BULLETS_MAX + 1 },
      (_, i) => `module.m${i}`
    )
    expect(
      PlanMarketingSchema.safeParse({ ...PLAN_MARKETING_DEFAULTS, bullets })
        .success
    ).toBe(false)
  })

  it("refuses a call to action target the landing cannot follow", () => {
    for (const ctaTarget of [
      "pricing",
      "http://example.com",
      "//example.com",
    ]) {
      expect(
        PlanMarketingSchema.safeParse({ ...PLAN_MARKETING_DEFAULTS, ctaTarget })
          .success
      ).toBe(false)
    }
    for (const ctaTarget of [
      "/pricing",
      "#plans",
      "https://example.com/x",
      "mailto:a@b.co",
    ]) {
      expect(
        PlanMarketingSchema.safeParse({ ...PLAN_MARKETING_DEFAULTS, ctaTarget })
          .success
      ).toBe(true)
    }
  })
})
