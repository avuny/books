import { describe, expect, it } from "vitest"
import { TranslationErrorCode } from "./errors.js"
import { validateTranslationWrite } from "./validation.js"

const options = { enabledLocales: ["en", "ar"] }

describe("validateTranslationWrite", () => {
  it("accepts an enabled locale and stores it under its canonical tag", () => {
    const result = validateTranslationWrite({ AR: "مخزن" }, options)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.translations).toEqual({ ar: "مخزن" })
    expect(result.base).toBeUndefined()
  })

  it("accepts a region variant only when that exact locale is enabled", () => {
    const withVariant = { enabledLocales: ["en", "ar", "ar-EG"] }

    const accepted = validateTranslationWrite({ "AR-eg": "مخزن" }, withVariant)
    expect(accepted.ok).toBe(true)
    if (!accepted.ok) return
    expect(accepted.translations).toEqual({ "ar-eg": "مخزن" })

    const refused = validateTranslationWrite({ "ar-EG": "مخزن" }, options)
    expect(refused.ok).toBe(false)
    if (refused.ok) return
    expect(refused.issues[0]?.code).toBe(TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED)
  })

  it("treats en in a write map as the English base, not a stored locale", () => {
    const result = validateTranslationWrite({ en: "Warehouse", ar: "مخزن" }, options)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.base).toBe("Warehouse")
    expect(result.translations).toEqual({ ar: "مخزن" })
  })

  it("refuses a disabled locale and returns no patch to apply", () => {
    const result = validateTranslationWrite({ fr: "Entrepôt" }, options)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues).toHaveLength(1)
    expect(result.issues[0]?.code).toBe(TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED)
    expect(Object.hasOwn(result, "translations")).toBe(false)
  })

  it("refuses a non-string value", () => {
    const result = validateTranslationWrite({ ar: 12 }, options)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues[0]?.code).toBe(TranslationErrorCode.TRANSLATION_VALUE_INVALID)
  })

  it("refuses a blank translation", () => {
    const result = validateTranslationWrite({ ar: "   " }, options)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues[0]?.code).toBe(TranslationErrorCode.TRANSLATION_VALUE_INVALID)
  })

  it("refuses a payload that is not a map", () => {
    const result = validateTranslationWrite(["ar"], options)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues[0]?.code).toBe(TranslationErrorCode.TRANSLATION_MAP_INVALID)
  })

  it("refuses the same locale written twice under different spellings", () => {
    const result = validateTranslationWrite(
      { "ar-EG": "أهلا", "ar-eg": "مرحبا" },
      { enabledLocales: ["en", "ar-EG"] }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues[0]?.code).toBe(TranslationErrorCode.TRANSLATION_MAP_INVALID)
  })

  it("refuses an unusable locale tag", () => {
    const result = validateTranslationWrite({ "not a locale!": "x" }, options)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues[0]?.code).toBe(TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED)
  })

  it("enforces a field limit only when one is given", () => {
    const limited = validateTranslationWrite({ ar: "مخزن" }, { ...options, maxLength: 2 })
    expect(limited.ok).toBe(false)

    const unlimited = validateTranslationWrite({ ar: "مخزن" }, options)
    expect(unlimited.ok).toBe(true)
  })

  it("reports every issue in one pass", () => {
    const result = validateTranslationWrite({ fr: "Entrepôt", ar: "" }, options)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues.map((issue) => issue.code)).toEqual([
      TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED,
      TranslationErrorCode.TRANSLATION_VALUE_INVALID,
    ])
  })
})
