import { describe, expect, it } from "vitest"
import { APP_TYPE_NAME_MAX_LENGTH } from "../platform-admin/app-types.js"
import {
  BA_DESCRIPTION_MAX_LENGTH,
  BA_LABEL_MAX_LENGTH,
} from "../platform-admin/business-applications.js"
import { isExcludedTranslationField } from "./exclusions.js"
import { PLATFORM_CATALOG_TRANSLATABLE_FIELDS } from "./platform-catalog-registry.js"
import { isTranslatableField, translatableFields } from "./registry.js"

describe("platform catalog field declaration", () => {
  it("declares the catalog fields with the fields' existing limits", () => {
    expect(PLATFORM_CATALOG_TRANSLATABLE_FIELDS).toEqual({
      "appType.name": { maxLength: APP_TYPE_NAME_MAX_LENGTH },
      "businessApplication.label": { maxLength: BA_LABEL_MAX_LENGTH },
      "businessApplication.description": {
        maxLength: BA_DESCRIPTION_MAX_LENGTH,
      },
    })
  })

  it("declares fields only, with no per-language entry", () => {
    for (const spec of Object.values(PLATFORM_CATALOG_TRANSLATABLE_FIELDS)) {
      expect(Object.keys(spec)).toEqual(["maxLength"])
    }
    expect(translatableFields(PLATFORM_CATALOG_TRANSLATABLE_FIELDS)).toEqual([
      "appType.name",
      "businessApplication.label",
      "businessApplication.description",
    ])
  })

  it("keeps the declared fields translatable and every excluded name out", () => {
    for (const field of translatableFields(
      PLATFORM_CATALOG_TRANSLATABLE_FIELDS
    )) {
      expect(
        isTranslatableField(PLATFORM_CATALOG_TRANSLATABLE_FIELDS, field)
      ).toBe(true)
      expect(isExcludedTranslationField(field)).toBe(false)
    }
    expect(
      isTranslatableField(
        PLATFORM_CATALOG_TRANSLATABLE_FIELDS,
        "employee.firstName"
      )
    ).toBe(false)
  })
})
