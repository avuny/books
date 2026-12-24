import { describe, expect, it } from "vitest"
import { BA_LABEL_MAX_LENGTH } from "../platform-admin/business-applications.js"
import { isExcludedTranslationField } from "./exclusions.js"
import { PLATFORM_VERSIONED_TRANSLATABLE_FIELDS } from "./platform-versioned-registry.js"
import { isTranslatableField, translatableFields } from "./registry.js"

describe("platform versioned-rows field declaration", () => {
  it("declares the versioned label fields with the label's existing limit", () => {
    expect(PLATFORM_VERSIONED_TRANSLATABLE_FIELDS).toEqual({
      "businessApplicationVersionMode.label": {
        maxLength: BA_LABEL_MAX_LENGTH,
      },
      "businessApplicationVersionSection.label": {
        maxLength: BA_LABEL_MAX_LENGTH,
      },
    })
  })

  it("declares fields only, with no per-language entry", () => {
    for (const spec of Object.values(PLATFORM_VERSIONED_TRANSLATABLE_FIELDS)) {
      expect(Object.keys(spec)).toEqual(["maxLength"])
    }
    expect(translatableFields(PLATFORM_VERSIONED_TRANSLATABLE_FIELDS)).toEqual([
      "businessApplicationVersionMode.label",
      "businessApplicationVersionSection.label",
    ])
  })

  it("keeps the declared fields translatable and every excluded name out", () => {
    for (const field of translatableFields(
      PLATFORM_VERSIONED_TRANSLATABLE_FIELDS
    )) {
      expect(
        isTranslatableField(PLATFORM_VERSIONED_TRANSLATABLE_FIELDS, field)
      ).toBe(true)
      expect(isExcludedTranslationField(field)).toBe(false)
    }
    expect(
      isTranslatableField(
        PLATFORM_VERSIONED_TRANSLATABLE_FIELDS,
        "employee.firstName"
      )
    ).toBe(false)
  })
})
