import { describe, expect, it } from "vitest"
import type { TaxClass, TaxCode, TaxGroup } from "@avuny/db"
import { toTaxClassDto, toTaxCodeDto, toTaxGroupDto } from "./tax.mapper.js"

const NOW = new Date("2026-12-23T12:00:00Z")

describe("tax mappers (#2075)", () => {
  // The field is optional on the DTO types; the mappers guarantee it is there.
  it("emit the stored map for class, group and code", () => {
    const cls = {
      id: "c-1",
      orgId: "org-1",
      kind: "ITEM",
      code: "STANDARD",
      nameEn: "Standard",
      nameAr: "قياسي",
      nameTranslations: { ar: "قياسي" },
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    } as TaxClass
    expect(toTaxClassDto(cls).nameTranslations).toEqual({ ar: "قياسي" })

    const grp = {
      id: "g-1",
      orgId: "org-1",
      code: "GROUP",
      nameEn: "Group",
      nameAr: "مجموعة",
      nameTranslations: { ar: "مجموعة" },
      status: "DRAFT",
      createdAt: NOW,
      updatedAt: NOW,
    } as TaxGroup
    expect(toTaxGroupDto(grp, []).nameTranslations).toEqual({ ar: "مجموعة" })

    const code = {
      id: "t-1",
      orgId: "org-1",
      code: "CODE",
      nameEn: "Code",
      nameAr: "رمز",
      nameTranslations: { ar: "رمز" },
      kind: "OTHER",
      direction: "SALES",
      behavior: "ADDED",
      withholdingBase: null,
      recoverable: true,
      status: "DRAFT",
      sourceRef: null,
      systemKey: null,
      signedOffBy: null,
      signedOffAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    } as TaxCode
    expect(toTaxCodeDto(code).nameTranslations).toEqual({ ar: "رمز" })
  })

  it("emit an empty map when the column comes back null from an old row", () => {
    const cls = {
      id: "c-1",
      orgId: "org-1",
      kind: "ITEM",
      code: "STANDARD",
      nameEn: "Standard",
      nameAr: "قياسي",
      nameTranslations: null,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    } as unknown as TaxClass
    expect(toTaxClassDto(cls).nameTranslations).toEqual({})
  })
})
