import { describe, expect, it } from "vitest"
import {
  EXCLUDED_TRANSLATION_FIELDS,
  isExcludedTranslationField,
} from "./exclusions.js"
import { isTranslatableField, translatableFields } from "./registry.js"

describe("employee-name exclusion", () => {
  it("names every employee name field as excluded", () => {
    expect(EXCLUDED_TRANSLATION_FIELDS).toContain("employee.firstName")
    expect(EXCLUDED_TRANSLATION_FIELDS).toContain("employee.lastName")
  })

  it("matches an excluded field exactly, not by substring", () => {
    expect(isExcludedTranslationField("employee.firstName")).toBe(true)
    expect(isExcludedTranslationField("employee.firstNameAlias")).toBe(false)
  })

  it("keeps an excluded field out of a registry that tries to opt it in", () => {
    const registry = {
      "department.name": { maxLength: 120 },
      "employee.firstName": {},
    }
    expect(isTranslatableField(registry, "department.name")).toBe(true)
    expect(isTranslatableField(registry, "employee.firstName")).toBe(false)
    expect(translatableFields(registry)).toEqual(["department.name"])
  })
})
