import { describe, expect, it } from "vitest"
import {
  inventoryAdjustmentTranslationsAr,
  inventoryAdjustmentTranslationsEn,
} from "@avuny/contracts"
import { inventoryAdjustmentCalculatorCopy } from "./use-inventory-adjustment-form-copy"

/**
 * #1529 item 1: the owner's screen showed `calculator.errors.missingOperand`, `calculator.apply`
 * and `calculator.cancel` rendered raw. The keys are in both locales now, and the contracts test
 * lists them by hand - which is exactly the weak point: a key added to the calculator copy and
 * forgotten in a locale would pass that list and still ship raw, because i18next returns the key
 * itself when a key is missing.
 *
 * These tests take the keys from the copy function itself, so the list cannot drift.
 */

/** Walk whatever the copy function returns and collect the keys it asked for. */
function askedKeys(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") {
    found.push(value)
  } else if (value && typeof value === "object") {
    for (const inner of Object.values(value as Record<string, unknown>)) {
      askedKeys(inner, found)
    }
  }
  return found
}

/** Does `path` ("calculator.errors.missingOperand") resolve to a non-empty string in `locale`? */
function hasKey(locale: unknown, path: string): boolean {
  let node: unknown = locale
  for (const part of path.split(".")) {
    if (!node || typeof node !== "object") return false
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === "string" && node.trim() !== ""
}

const asked = askedKeys(inventoryAdjustmentCalculatorCopy((key) => key))

describe("inventory adjustment calculator copy (#1529)", () => {
  it("asks for the whole calculator surface, not a subset", () => {
    // 7 labels + 7 key labels + 10 error messages, plus title/expression/result/apply/cancel/
    // clear/backspace. A drop below this means a control lost its copy.
    expect(asked.length).toBeGreaterThanOrEqual(23)
    expect(new Set(asked).size).toBe(asked.length)
  })

  it("every key it asks for exists in English", () => {
    for (const key of asked) {
      expect(
        hasKey(inventoryAdjustmentTranslationsEn, key),
        `en.json is missing ${key}`
      ).toBe(true)
    }
  })

  it("every key it asks for exists in Arabic", () => {
    for (const key of asked) {
      expect(
        hasKey(inventoryAdjustmentTranslationsAr, key),
        `ar.json is missing ${key}`
      ).toBe(true)
    }
  })

  it("fails the way the defect failed: a key added here but missing from a locale is caught", () => {
    // This is the direction that matters. The owner's raw key shipped because nothing tied the
    // copy the calculator renders to the locale files. Adding an unbacked key here must break the
    // two tests above, so assert the mechanism directly on a key that does not exist.
    expect(
      hasKey(
        inventoryAdjustmentTranslationsEn,
        "calculator.errors.aKeyNobodyAdded"
      )
    ).toBe(false)
    expect(
      hasKey(
        inventoryAdjustmentTranslationsAr,
        "calculator.errors.aKeyNobodyAdded"
      )
    ).toBe(false)
    // And the keys that do exist resolve to real copy, not to the key echoed back.
    expect(hasKey(inventoryAdjustmentTranslationsEn, "calculator.apply")).toBe(
      true
    )
    expect(hasKey(inventoryAdjustmentTranslationsAr, "calculator.apply")).toBe(
      true
    )
  })
})
