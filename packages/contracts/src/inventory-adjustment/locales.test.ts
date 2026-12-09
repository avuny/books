import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { SYSTEM_INVENTORY_ADJUSTMENT_REASONS } from "./constants.js"

function leafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafPaths(value as Record<string, unknown>, path)
      : [path]
  })
}

describe("inventory-adjustment locales", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort())
  })

  it("every form placeholder is a locale key in both locales (#1197)", () => {
    const enFields = en.fields as Record<string, string>
    const arFields = ar.fields as Record<string, string>
    for (const key of [
      "referenceNumberPlaceholder",
      "datePlaceholder",
      "warehousePlaceholder",
      "reasonPlaceholder",
      "descriptionPlaceholder",
      "itemPlaceholder",
      "locationPlaceholder",
      "unitPlaceholder",
      "batchPlaceholder",
      "notesPlaceholder",
    ]) {
      expect(enFields[key], `en fields.${key}`).toBeTruthy()
      expect(arFields[key], `ar fields.${key}`).toBeTruthy()
    }
    // The select placeholders are real translations, not the English literal
    // carried over: an Arabic user must not read English over an Arabic label.
    for (const key of [
      "warehousePlaceholder",
      "reasonPlaceholder",
      "itemPlaceholder",
      "locationPlaceholder",
      "unitPlaceholder",
      "batchPlaceholder",
    ]) {
      expect(arFields[key]).not.toBe(enFields[key])
    }
  })

  it("labels.reasons carries every system reason name in both locales, matching the constants (#1197)", () => {
    const enReasons = (en.labels as Record<string, Record<string, string>>)
      .reasons as Record<string, string>
    const arReasons = (ar.labels as Record<string, Record<string, string>>)
      .reasons as Record<string, string>
    for (const reason of SYSTEM_INVENTORY_ADJUSTMENT_REASONS) {
      expect(enReasons[reason.code]).toBe(reason.nameEn)
      expect(arReasons[reason.code]).toBe(reason.nameAr)
    }
  })
})
