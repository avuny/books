import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { SYSTEM_INVENTORY_ADJUSTMENT_REASONS } from "./constants.js"
import { InventoryAdjustmentErrorCode } from "./errors.js"

function leafEntries(
  obj: Record<string, unknown>,
  prefix = ""
): Array<[string, string]> {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafEntries(value as Record<string, unknown>, path)
      : [[path, String(value)] as [string, string]]
  })
}

function placeholders(text: string): string[] {
  return (text.match(/\{([a-zA-Z0-9_-]+)\}/g) ?? []).sort()
}

describe("inventory-adjustment locales", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(
      leafEntries(ar)
        .map(([key]) => key)
        .sort()
    ).toEqual(
      leafEntries(en)
        .map(([key]) => key)
        .sort()
    )
  })

  it("carries every calculator key the shared Calculator asks for (#1529)", () => {
    // A raw key reached the owner's screen because the build carried a stale bundle. This is the
    // guard that turns a missing key into a red test rather than a screenshot.
    const required = [
      "calculator.title",
      "calculator.expressionLabel",
      "calculator.resultLabel",
      "calculator.apply",
      "calculator.cancel",
      "calculator.clear",
      "calculator.backspace",
      "calculator.keys.add",
      "calculator.keys.subtract",
      "calculator.keys.multiply",
      "calculator.keys.divide",
      "calculator.keys.openParenthesis",
      "calculator.keys.closeParenthesis",
      "calculator.errors.fallback",
      "calculator.errors.emptyExpression",
      "calculator.errors.invalidCharacter",
      "calculator.errors.malformedNumber",
      "calculator.errors.unexpectedToken",
      "calculator.errors.missingOperand",
      "calculator.errors.unbalancedParenthesis",
      "calculator.errors.divideByZero",
      "calculator.errors.expressionTooLong",
      "calculator.errors.numberTooLong",
    ]
    const enKeys = new Set(leafEntries(en).map(([key]) => key))
    const arKeys = new Set(leafEntries(ar).map(([key]) => key))
    for (const key of required) {
      expect(enKeys.has(key), `en.json is missing ${key}`).toBe(true)
      expect(arKeys.has(key), `ar.json is missing ${key}`).toBe(true)
    }
  })

  it("placeholders match between en.json and ar.json", () => {
    const arByKey = new Map(leafEntries(ar))
    for (const [key, value] of leafEntries(en)) {
      expect(placeholders(arByKey.get(key) ?? "")).toEqual(placeholders(value))
    }
  })

  it("carries the full pagination copy set in both locales (#1214)", () => {
    // The list passed literal English into DataTablePagination (or keys the
    // Arabic bundle did not have), so the controls stayed English in Arabic.
    for (const locale of [en, ar]) {
      expect(Object.keys(locale.pagination).sort()).toEqual([
        "goTo",
        "nav",
        "next",
        "pageOf",
        "previous",
        "rowsPerPage",
        "showing",
      ])
      for (const value of Object.values(locale.pagination)) {
        expect(value.trim()).not.toBe("")
      }
    }
    expect(ar.pagination.previous).not.toBe(en.pagination.previous)
    expect(ar.pagination.next).not.toBe(en.pagination.next)
    expect(ar.pagination.rowsPerPage).not.toBe(en.pagination.rowsPerPage)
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
  it("every InventoryAdjustmentErrorCode has a translation in errors.<CODE> in both en and ar", () => {
    for (const code of Object.values(InventoryAdjustmentErrorCode)) {
      expect((en.errors as Record<string, string>)[code]).toBeDefined()
      expect((ar.errors as Record<string, string>)[code]).toBeDefined()
    }
  })
})
