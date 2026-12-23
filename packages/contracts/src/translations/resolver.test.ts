import { describe, expect, it } from "vitest"
import {
  localeFallbackChain,
  normalizeLocaleTag,
  resolveTranslation,
  resolveTranslationFields,
} from "./resolver.js"

describe("normalizeLocaleTag", () => {
  it("lower-cases and folds underscores to hyphens", () => {
    expect(normalizeLocaleTag("AR-eg")).toBe("ar-eg")
    expect(normalizeLocaleTag(" ar_EG ")).toBe("ar-eg")
  })

  it("rejects a tag the resolver could never look up", () => {
    expect(normalizeLocaleTag("")).toBeNull()
    expect(normalizeLocaleTag("   ")).toBeNull()
    expect(normalizeLocaleTag("not a locale!")).toBeNull()
  })
})

describe("localeFallbackChain", () => {
  it("tries the exact tag before the language-only form", () => {
    expect(localeFallbackChain("ar-EG")).toEqual(["ar-eg", "ar"])
  })

  it("has one candidate for a language-only tag", () => {
    expect(localeFallbackChain("ar")).toEqual(["ar"])
  })

  it("has no candidates for an unusable tag", () => {
    expect(localeFallbackChain("!!")).toEqual([])
  })
})

describe("resolveTranslation", () => {
  const translations = { ar: "مرحبا", "ar-eg": "أهلا" }

  it("prefers the exact locale", () => {
    expect(resolveTranslation(translations, "ar-EG", "Hello")).toBe("أهلا")
  })

  it("falls back to the language-only locale (ar-EG -> ar)", () => {
    expect(resolveTranslation({ ar: "مرحبا" }, "ar-EG", "Hello")).toBe("مرحبا")
  })

  it("falls back to the English base when the locale is missing", () => {
    expect(resolveTranslation(translations, "fr", "Hello")).toBe("Hello")
  })

  it("treats a blank stored value as absent rather than showing an empty field", () => {
    expect(resolveTranslation({ ar: "   " }, "ar", "Hello")).toBe("Hello")
  })

  it("uses the base for a null or missing map", () => {
    expect(resolveTranslation(null, "ar", "Hello")).toBe("Hello")
    expect(resolveTranslation(undefined, "ar", "Hello")).toBe("Hello")
  })
})

describe("resolveTranslationFields", () => {
  it("resolves every field with its own map", () => {
    const resolved = resolveTranslationFields(
      { name: { ar: "مخزن" }, note: null },
      "ar-EG",
      { name: "Warehouse", note: "Main" }
    )
    expect(resolved).toEqual({ name: "مخزن", note: "Main" })
  })
})
