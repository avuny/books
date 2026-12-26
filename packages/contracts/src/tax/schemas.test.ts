import { describe, expect, it } from "vitest"
import {
  CreateTaxClassSchema,
  CreateTaxCodeSchema,
  CreateTaxGroupSchema,
  UpdateTaxClassSchema,
  UpdateTaxCodeSchema,
  UpdateTaxGroupSchema,
} from "./schemas.js"

describe("tax name translations (#2075)", () => {
  it("accepts creates carrying a nameTranslations map for classes, groups and codes", () => {
    expect(
      CreateTaxClassSchema.safeParse({
        kind: "ITEM",
        code: "STANDARD",
        nameEn: "Standard",
        nameAr: "قياسي",
        nameTranslations: { ar: "قياسي" },
      }).success
    ).toBe(true)
    expect(
      CreateTaxGroupSchema.safeParse({
        code: "GROUP",
        nameEn: "Group",
        nameAr: "مجموعة",
        nameTranslations: { ar: "مجموعة" },
        members: [{ taxCodeId: "00000000-0000-4000-a000-000000000001" }],
      }).success
    ).toBe(true)
    expect(
      CreateTaxCodeSchema.safeParse({
        code: "CODE",
        nameEn: "Code",
        nameAr: "رمز",
        nameTranslations: { ar: "رمز" },
        kind: "OTHER",
        direction: "SALES",
        behavior: "ADDED",
      }).success
    ).toBe(true)
  })

  it("rejects an empty translation value on update", () => {
    expect(UpdateTaxClassSchema.safeParse({ nameTranslations: { ar: "" } }).success).toBe(false)
    expect(UpdateTaxGroupSchema.safeParse({ nameTranslations: { ar: "" } }).success).toBe(false)
    expect(UpdateTaxCodeSchema.safeParse({ nameTranslations: { ar: "" } }).success).toBe(false)
  })

  it("rejects a locale tag that is not BCP-47 shaped", () => {
    expect(UpdateTaxCodeSchema.safeParse({ nameTranslations: { "not a tag": "x" } }).success).toBe(
      false
    )
  })
})
