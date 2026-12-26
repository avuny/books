import { describe, expect, it } from "vitest"

import { taxDisplayName, taxNameArDraft, taxNamePayload } from "./tax-name"
import { formatTaxClassOption } from "./use-tax-class-options"

const entity = {
  nameEn: "Standard",
  nameAr: "قياسي قديم",
  nameTranslations: { ar: "قياسي", "ar-eg": "قياسي مصري" },
}

describe("taxDisplayName (#2075)", () => {
  it("exact tag beats language-only", () => {
    expect(taxDisplayName(entity, "ar-EG")).toBe("قياسي مصري")
  })

  it("falls back to the language-only tag", () => {
    expect(
      taxDisplayName({ ...entity, nameTranslations: { ar: "قياسي" } }, "ar-EG")
    ).toBe("قياسي")
  })

  it("map wins over the legacy nameAr column", () => {
    expect(taxDisplayName(entity, "ar")).toBe("قياسي")
  })

  it("empty or absent map falls back to legacy nameAr for ar", () => {
    expect(taxDisplayName({ ...entity, nameTranslations: {} }, "ar")).toBe("قياسي قديم")
    expect(taxDisplayName({ nameEn: "Standard", nameAr: "قياسي قديم" }, "ar")).toBe("قياسي قديم")
  })

  it("en, undefined and unknown locales read the base", () => {
    expect(taxDisplayName(entity, "en")).toBe("Standard")
    expect(taxDisplayName(entity)).toBe("Standard")
    expect(taxDisplayName(entity, "fr")).toBe("Standard")
  })

  it("a whitespace map value is treated as absent", () => {
    expect(
      taxDisplayName({ ...entity, nameTranslations: { ar: "  " } }, "ar")
    ).toBe("قياسي قديم")
  })
})

describe("tax name write surface (#2075)", () => {
  it("draft seeds Arabic from the map first", () => {
    expect(taxNameArDraft(entity)).toBe("قياسي")
    expect(taxNameArDraft({ nameEn: "Standard", nameAr: "قياسي قديم" })).toBe("قياسي قديم")
  })

  it("payload trims and carries ar in the map with no en key", () => {
    expect(taxNamePayload(" Standard ", " قياسي ")).toEqual({
      nameEn: "Standard",
      nameAr: "قياسي",
      nameTranslations: { ar: "قياسي" },
    })
  })

  it("picker label reads the map in the reader's language", () => {
    expect(formatTaxClassOption({ id: "1", code: "STD", ...entity }, "ar")).toEqual({
      id: "1",
      name: "قياسي (STD)",
    })
    expect(formatTaxClassOption({ id: "1", code: "STD", ...entity }, "en")).toEqual({
      id: "1",
      name: "Standard (STD)",
    })
  })
})
