import { describe, expect, it } from "vitest"

import {
  isDefaultEligibleKind,
  isKindEligibleForMethod,
  kindForMethod,
} from "./payment-account.boundary.js"

describe("payment account boundary eligibility (F1 #669)", () => {
  it("cash settles cash and bank settles bank, never the other way", () => {
    expect(kindForMethod("cash")).toBe("cash")
    expect(isKindEligibleForMethod("cash", "cash")).toBe(true)
    expect(isKindEligibleForMethod("bank", "bank")).toBe(true)
    expect(isKindEligibleForMethod("bank", "cash")).toBe(false)
    expect(isKindEligibleForMethod("cash", "bank")).toBe(false)
  })

  it("clearing settles only bank-method card receipts and is never a default", () => {
    expect(isKindEligibleForMethod("clearing", "bank")).toBe(true)
    expect(isKindEligibleForMethod("clearing", "cash")).toBe(false)
    expect(isKindEligibleForMethod("bank", "bank", "card_clearing")).toBe(false)
    expect(isDefaultEligibleKind("clearing")).toBe(false)
    expect(isDefaultEligibleKind("cash")).toBe(true)
    expect(isDefaultEligibleKind("bank")).toBe(true)
  })
})
