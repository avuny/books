import { describe, expect, it } from "vitest"
import { CreateUnitSchema, UpdateUnitSchema } from "./schemas.js"
import { SYSTEM_UNITS } from "./system-units.js"

describe("CreateUnitSchema", () => {
  it("accepts valid unit input", () => {
    const valid = { name: "Kilogram", symbol: "kg", type: "weight" as const }
    expect(CreateUnitSchema.safeParse(valid).success).toBe(true)
  })

  it("rejects empty name or symbol", () => {
    expect(CreateUnitSchema.safeParse({ name: "", symbol: "kg", type: "weight" }).success).toBe(false)
    expect(CreateUnitSchema.safeParse({ name: "Kilogram", symbol: "", type: "weight" }).success).toBe(false)
  })

  it("accepts an Arabic name and rejects a blank one (#1223)", () => {
    const base = { name: "Kilogram", symbol: "kg", type: "weight" as const }
    expect(CreateUnitSchema.safeParse({ ...base, nameAr: "كيلوغرام" }).success).toBe(true)
    expect(CreateUnitSchema.safeParse({ ...base, nameAr: "  " }).success).toBe(false)
  })

  it("rejects invalid measurement type", () => {
    expect(CreateUnitSchema.safeParse({ name: "Kilogram", symbol: "kg", type: "invalid" }).success).toBe(false)
  })
})

describe("UpdateUnitSchema", () => {
  it("needs at least one field", () => {
    expect(UpdateUnitSchema.safeParse({}).success).toBe(false)
    expect(UpdateUnitSchema.safeParse({ name: "New Name" }).success).toBe(true)
    expect(UpdateUnitSchema.safeParse({ isActive: false }).success).toBe(true)
  })

  it("accepts setting and clearing the Arabic name (#1223)", () => {
    expect(UpdateUnitSchema.safeParse({ nameAr: "صندوق" }).success).toBe(true)
    expect(UpdateUnitSchema.safeParse({ nameAr: null }).success).toBe(true)
  })
})

describe("SYSTEM_UNITS", () => {
  it("every system unit carries an Arabic name (#1223)", () => {
    expect(SYSTEM_UNITS.length).toBe(29)
    for (const u of SYSTEM_UNITS) {
      expect(u.nameAr, u.symbol).toMatch(/[\u0600-\u06FF]/)
    }
  })
})

describe("unit name translations (#2071)", () => {
  it("accepts a create with a nameTranslations map", () => {
    const parsed = CreateUnitSchema.safeParse({
      name: "Kilogram",
      symbol: "kg",
      type: "weight",
      nameTranslations: { ar: "كيلوغرام" },
    })
    expect(parsed.success).toBe(true)
  })

  it("rejects an empty translation value", () => {
    const parsed = CreateUnitSchema.safeParse({
      name: "Kilogram",
      symbol: "kg",
      type: "weight",
      nameTranslations: { ar: "" },
    })
    expect(parsed.success).toBe(false)
  })

  it("rejects a locale tag that is not BCP-47 shaped", () => {
    const parsed = UpdateUnitSchema.safeParse({ nameTranslations: { "not a tag": "x" } })
    expect(parsed.success).toBe(false)
  })
})
