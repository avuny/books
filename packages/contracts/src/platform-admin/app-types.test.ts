import { describe, expect, it } from "vitest"
import {
  APP_TYPE_SEEDS,
  PlatformAppTypeCreateSchema,
  PlatformAppTypeUpdateSchema,
  PlatformOrganizationAppTypeSchema,
} from "./app-types.js"

describe("app type contracts (#1772)", () => {
  it("seeds ERP, GYM and Dental as rows with both names", () => {
    expect(APP_TYPE_SEEDS.map((s) => s.key)).toEqual(["erp", "gym", "dental"])
    for (const seed of APP_TYPE_SEEDS) {
      expect(seed.nameEn.length).toBeGreaterThan(0)
      expect(seed.nameAr.length).toBeGreaterThan(0)
      // Seed definition carries the map shape (#2073 dual-write).
      expect(seed.nameTranslations.ar).toBe(seed.nameAr)
    }
  })

  it("create needs a lower-kebab key and both names", () => {
    expect(
      PlatformAppTypeCreateSchema.safeParse({
        key: "clinic",
        name: { en: "Clinic", ar: "عيادة" },
      }).success
    ).toBe(true)
    expect(
      PlatformAppTypeCreateSchema.safeParse({
        key: "Clinic",
        name: { en: "Clinic", ar: "عيادة" },
      }).success
    ).toBe(false)
    expect(
      PlatformAppTypeCreateSchema.safeParse({
        key: "clinic",
        name: { en: "Clinic", ar: "" },
      }).success
    ).toBe(false)
  })

  it("create/update accept an optional translation write map (#2073)", () => {
    expect(
      PlatformAppTypeCreateSchema.safeParse({
        key: "clinic",
        name: { en: "Clinic", ar: "عيادة" },
        nameTranslations: { ar: "عيادة" },
      }).success
    ).toBe(true)
    expect(
      PlatformAppTypeUpdateSchema.safeParse({
        name: { en: "Clinic", ar: "عيادة" },
        nameTranslations: { ar: "عيادة" },
        isActive: true,
      }).success
    ).toBe(true)
  })

  it("update carries both names and the active flag; org type may be null", () => {
    expect(
      PlatformAppTypeUpdateSchema.safeParse({
        name: { en: "Gym", ar: "صالة" },
        isActive: false,
      }).success
    ).toBe(true)
    expect(
      PlatformOrganizationAppTypeSchema.safeParse({ appTypeId: null }).success
    ).toBe(true)
  })
})
