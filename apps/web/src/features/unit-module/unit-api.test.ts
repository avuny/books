import { describe, expect, it } from "vitest"

import { normalizeUnit, unitDisplayName, unitLabel } from "./unit-api"

describe("unit-api normalization", () => {
  it("normalizes unit correctly", () => {
    const unit = normalizeUnit({
      id: "u-kg",
      orgId: null,
      name: "Kilogram",
      symbol: "kg",
      type: "weight",
      isActive: true,
      isSystem: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    })

    expect(unit.id).toBe("u-kg")
    expect(unit.isSystem).toBe(true)
    expect(unit.orgId).toBeNull()
  })

  it("formats unitLabel correctly", () => {
    expect(unitLabel({ name: "Kilogram", symbol: "kg" })).toBe("Kilogram (kg)")
  })

  it("shows the Arabic name to Arabic readers, falling back to name (#1223)", () => {
    const kg = { name: "Kilogram", nameAr: "كيلوغرام", symbol: "kg" }
    expect(unitDisplayName(kg, "ar")).toBe("كيلوغرام")
    expect(unitDisplayName(kg, "en")).toBe("Kilogram")
    expect(unitLabel(kg, "ar")).toBe("كيلوغرام (kg)")
    expect(unitDisplayName({ name: "Crate", nameAr: null }, "ar")).toBe("Crate")
  })
})

describe("unitDisplayName with the translations map (#2071)", () => {
  it("prefers the exact locale tag, then the language-only tag", () => {
    const unit = { name: "Kilogram", nameTranslations: { ar: "كيلوغرام" } }
    expect(unitDisplayName(unit, "ar-EG")).toBe("كيلوغرام")
    expect(unitDisplayName(unit, "ar")).toBe("كيلوغرام")
  })

  it("lets the map win over the legacy nameAr column", () => {
    const unit = {
      name: "Crate",
      nameAr: "قديم",
      nameTranslations: { ar: "جديد" },
    }
    expect(unitDisplayName(unit, "ar")).toBe("جديد")
  })

  it("falls back to the legacy nameAr when the map has no entry", () => {
    const unit = { name: "Crate", nameAr: "صندوق", nameTranslations: {} }
    expect(unitDisplayName(unit, "ar")).toBe("صندوق")
  })

  it("falls back to the base name for a locale with no entry", () => {
    const unit = {
      name: "Crate",
      nameAr: "صندوق",
      nameTranslations: { ar: "صندوق" },
    }
    expect(unitDisplayName(unit, "en")).toBe("Crate")
    expect(unitDisplayName(unit, undefined)).toBe("Crate")
  })
})
