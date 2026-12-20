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
