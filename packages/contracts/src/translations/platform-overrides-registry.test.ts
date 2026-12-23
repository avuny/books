import { describe, expect, it } from "vitest"
import {
  MODULE_OVERRIDE_DESCRIPTION_MAX,
  MODULE_OVERRIDE_NAME_MAX,
} from "../platform-admin/module-overrides.js"
import { SIDEBAR_OVERRIDE_LABEL_MAX } from "../sidebar/overrides.js"
import { isExcludedTranslationField } from "./exclusions.js"
import { PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS } from "./platform-overrides-registry.js"
import { isTranslatableField, translatableFields } from "./registry.js"

describe("platform overrides field declaration", () => {
  it("declares the override fields with the fields' existing limits", () => {
    expect(PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS).toEqual({
      "moduleOverride.name": { maxLength: MODULE_OVERRIDE_NAME_MAX },
      "moduleOverride.description": {
        maxLength: MODULE_OVERRIDE_DESCRIPTION_MAX,
      },
      "sidebarOverride.label": { maxLength: SIDEBAR_OVERRIDE_LABEL_MAX },
    })
  })

  it("declares fields only, with no per-language entry", () => {
    for (const spec of Object.values(PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS)) {
      expect(Object.keys(spec)).toEqual(["maxLength"])
    }
    expect(translatableFields(PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS)).toEqual([
      "moduleOverride.name",
      "moduleOverride.description",
      "sidebarOverride.label",
    ])
  })

  it("keeps the declared fields translatable and every excluded name out", () => {
    for (const field of translatableFields(
      PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS
    )) {
      expect(
        isTranslatableField(PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS, field)
      ).toBe(true)
      expect(isExcludedTranslationField(field)).toBe(false)
    }
    expect(
      isTranslatableField(
        PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS,
        "employee.firstName"
      )
    ).toBe(false)
  })
})
