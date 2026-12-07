import { describe, expect, it } from "vitest"
import { PAYMENT_ACCOUNT_KINDS } from "../payment-account/index.js"
import {
  PAYMENT_METHOD_CHANNELS,
  PAYMENT_METHOD_CONFIRMATION_POLICIES,
  PAYMENT_METHOD_DIRECTIONS,
  PAYMENT_METHOD_FAMILIES,
  PAYMENT_METHOD_LEGACY_METHODS,
} from "./constants.js"
import { PAYMENT_METHOD_PACKS } from "./packs.js"
import { isPaymentMethodKey } from "./rules.js"

describe("payment method packs", () => {
  it("ships a generic pack and an Egypt pack", () => {
    expect(PAYMENT_METHOD_PACKS.map((p) => p.countryCode)).toEqual([null, "EG"])
    expect(PAYMENT_METHOD_PACKS.map((p) => p.methods.length)).toEqual([6, 7])
  })

  it("every entry is well-formed catalogue data", () => {
    for (const pack of PAYMENT_METHOD_PACKS) {
      const keys = new Set<string>()
      for (const entry of pack.methods) {
        expect(isPaymentMethodKey(entry.methodKey)).toBe(true)
        expect(keys.has(entry.methodKey)).toBe(false)
        keys.add(entry.methodKey)
        expect(PAYMENT_METHOD_FAMILIES).toContain(entry.family)
        expect(PAYMENT_METHOD_DIRECTIONS).toContain(entry.direction)
        expect(entry.channels.length).toBeGreaterThan(0)
        for (const channel of entry.channels) {
          expect(PAYMENT_METHOD_CHANNELS).toContain(channel)
        }
        expect(PAYMENT_METHOD_CONFIRMATION_POLICIES).toContain(entry.confirmationPolicy)
        expect(entry.eligibleAccountKinds.length).toBeGreaterThan(0)
        for (const kind of entry.eligibleAccountKinds) {
          expect(PAYMENT_ACCOUNT_KINDS).toContain(kind)
        }
        expect(
          entry.legacyMethod === null ||
            (PAYMENT_METHOD_LEGACY_METHODS as readonly string[]).includes(entry.legacyMethod),
        ).toBe(true)
        expect(entry.labelEn.trim().length).toBeGreaterThan(0)
        expect(entry.labelAr.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it("legacy cash and bank keep their stable keys in every pack", () => {
    for (const pack of PAYMENT_METHOD_PACKS) {
      const byKey = new Map(pack.methods.map((m) => [m.methodKey, m]))
      expect(byKey.get("cash")?.legacyMethod).toBe("cash")
      expect(byKey.get("bank_transfer")?.legacyMethod).toBe("bank")
    }
  })
})
