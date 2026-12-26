import { describe, expect, it } from "vitest"
import { isEmptyTranslationMerge, planTranslationMerge } from "./merge.js"

describe("planTranslationMerge", () => {
  it("patches only the locales the write changes", () => {
    const plan = planTranslationMerge({ ok: true, translations: { ar: "مخزن" } })
    expect(plan).toEqual({ patch: { ar: "مخزن" } })
    expect(isEmptyTranslationMerge(plan)).toBe(false)
  })

  it("carries the base separately from the map", () => {
    const plan = planTranslationMerge({ ok: true, base: "Warehouse", translations: { ar: "مخزن" } })
    expect(plan).toEqual({ patch: { ar: "مخزن" }, base: "Warehouse" })
  })

  it("is not empty when only the base changes", () => {
    const plan = planTranslationMerge({ ok: true, base: "Warehouse", translations: {} })
    expect(plan.patch).toEqual({})
    expect(isEmptyTranslationMerge(plan)).toBe(false)
  })

  it("is empty when the write changes nothing", () => {
    expect(isEmptyTranslationMerge(planTranslationMerge({ ok: true, translations: {} }))).toBe(true)
  })

  it("copies the map so a later mutation cannot alter the plan", () => {
    const translations = { ar: "مخزن" }
    const plan = planTranslationMerge({ ok: true, translations })
    translations.ar = "تغيير"
    expect(plan.patch.ar).toBe("مخزن")
  })
})
