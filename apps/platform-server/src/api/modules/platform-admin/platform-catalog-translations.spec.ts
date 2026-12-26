import { describe, expect, it } from "vitest"
import { planCatalogFieldWrite } from "./platform-catalog-translations.js"

/** #2073 catalog dual-write: agreement enforced, both stores written. */
describe("planCatalogFieldWrite", () => {
  const base = { base: "ERP", legacyAr: "تخطيط", maxLength: 80, field: "name" }

  it("writes the legacy Arabic into the map when no map is sent", () => {
    expect(planCatalogFieldWrite(base)).toEqual({
      ok: true,
      base: "ERP",
      legacyAr: "تخطيط",
      translations: { ar: "تخطيط" },
    })
  })

  it("accepts an agreeing map, en meaning the base", () => {
    expect(
      planCatalogFieldWrite({
        ...base,
        map: { en: "ERP", ar: "تخطيط" },
      })
    ).toEqual({
      ok: true,
      base: "ERP",
      legacyAr: "تخطيط",
      translations: { ar: "تخطيط" },
    })
  })

  it("refuses a map that disagrees with the legacy Arabic", () => {
    const planned = planCatalogFieldWrite({ ...base, map: { ar: "أخرى" } })
    expect(planned.ok).toBe(false)
    if (!planned.ok)
      expect(planned.error).toBe("TRANSLATION_VALUE_INVALID")
  })

  it("refuses a map whose en disagrees with the base", () => {
    const planned = planCatalogFieldWrite({ ...base, map: { en: "Other" } })
    expect(planned.ok).toBe(false)
  })

  it("preserves stored locales on a legacy-only update", () => {
    expect(
      planCatalogFieldWrite({ ...base, existing: { ar: "قديم", fr: "ancien" } })
    ).toEqual({
      ok: true,
      base: "ERP",
      legacyAr: "تخطيط",
      translations: { ar: "تخطيط", fr: "ancien" },
    })
  })

  it("refuses a disabled locale so nothing is written", () => {
    const planned = planCatalogFieldWrite({ ...base, map: { fr: "ERP fr" } })
    expect(planned.ok).toBe(false)
    if (!planned.ok)
      expect(planned.error).toBe("TRANSLATION_LOCALE_UNSUPPORTED")
  })
})
