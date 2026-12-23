import { describe, expect, it } from "vitest"
import type { Unit } from "@avuny/db"
import { toUnitDto } from "./unit.mapper.js"

const NOW = new Date("2026-12-23T12:00:00Z")
const row = (o: Partial<Unit> = {}): Unit => ({
  id: "u-1",
  orgId: "org-1",
  name: "Kilogram",
  nameAr: null,
  nameTranslations: {},
  symbol: "kg",
  type: "weight",
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})

describe("toUnitDto (#2071)", () => {
  // The field is optional on the DTO type; the mapper is what guarantees it is there.
  it("emits an empty map for a row whose column holds the default", () => {
    expect(toUnitDto(row()).nameTranslations).toEqual({})
  })

  it("emits the stored map when the row has one", () => {
    expect(toUnitDto(row({ nameTranslations: { ar: "كيلوغرام" } })).nameTranslations).toEqual({
      ar: "كيلوغرام",
    })
  })

  it("still emits the map when the column comes back null from an old row", () => {
    const dto = toUnitDto(row({ nameTranslations: null as unknown as Record<string, string> }))
    expect(dto.nameTranslations).toEqual({})
  })
})
