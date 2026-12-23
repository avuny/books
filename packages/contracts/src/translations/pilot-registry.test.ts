import { describe, expect, it } from "vitest"
import { ORG_STRUCTURE_NAME_MAX_LENGTH } from "../org-structure/constants.js"
import { isExcludedTranslationField } from "./exclusions.js"
import { PILOT_TRANSLATABLE_FIELDS } from "./pilot-registry.js"
import { isTranslatableField, translatableFields } from "./registry.js"

describe("pilot field declaration", () => {
  it("declares the HR department name with the field's existing limit", () => {
    expect(PILOT_TRANSLATABLE_FIELDS["hrDepartment.name"]).toEqual({
      maxLength: ORG_STRUCTURE_NAME_MAX_LENGTH,
    })
  })

  it("declares fields only, with no per-language entry", () => {
    for (const spec of Object.values(PILOT_TRANSLATABLE_FIELDS)) {
      expect(Object.keys(spec)).toEqual(["maxLength"])
    }
    expect(translatableFields(PILOT_TRANSLATABLE_FIELDS)).toEqual(["hrDepartment.name"])
  })

  it("keeps the declared field translatable and every excluded name out", () => {
    expect(isTranslatableField(PILOT_TRANSLATABLE_FIELDS, "hrDepartment.name")).toBe(true)
    expect(isTranslatableField(PILOT_TRANSLATABLE_FIELDS, "employee.firstName")).toBe(false)
    expect(isExcludedTranslationField("hrDepartment.name")).toBe(false)
  })
})
