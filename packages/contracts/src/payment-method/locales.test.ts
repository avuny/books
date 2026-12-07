import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { PaymentMethodErrorCode } from "./errors.js"
import {
  PAYMENT_METHOD_CHANNELS,
  PAYMENT_METHOD_CONFIRMATION_POLICIES,
  PAYMENT_METHOD_DIRECTIONS,
  PAYMENT_METHOD_FAMILIES,
} from "./constants.js"

function leafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafPaths(value as Record<string, unknown>, path)
      : [path]
  })
}

const placeholders = (text: string) => (text.match(/\{[a-zA-Z0-9_-]+\}/g) ?? []).sort()

describe("payment-method locales", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort())
  })

  it("every error code has a translation in both locales", () => {
    for (const code of Object.values(PaymentMethodErrorCode)) {
      expect((en.errors as Record<string, string>)[code]).toBeTruthy()
      expect((ar.errors as Record<string, string>)[code]).toBeTruthy()
    }
  })

  it("every family, direction, channel and confirmation policy has a label in both locales", () => {
    const groups = [
      ["family", PAYMENT_METHOD_FAMILIES],
      ["direction", PAYMENT_METHOD_DIRECTIONS],
      ["channel", PAYMENT_METHOD_CHANNELS],
      ["confirmationPolicy", PAYMENT_METHOD_CONFIRMATION_POLICIES],
    ] as const
    for (const [group, values] of groups) {
      for (const value of values) {
        expect(
          (en.labels as Record<string, Record<string, string>>)[group]![value],
        ).toBeTruthy()
        expect(
          (ar.labels as Record<string, Record<string, string>>)[group]![value],
        ).toBeTruthy()
      }
    }
  })

  it("uses single-brace placeholders that match across locales", () => {
    const flat = (o: Record<string, unknown>) =>
      Object.fromEntries(leafPaths(o).map((p) => [p, p.split(".").reduce<any>((a, k) => a[k], o) as string]))
    const e = flat(en)
    const a = flat(ar)
    for (const key of Object.keys(e)) {
      expect(e[key]).not.toMatch(/\{\{/)
      expect(placeholders(a[key]!)).toEqual(placeholders(e[key]!))
    }
  })
})
