import { describe, expect, it } from "vitest"
import { posSaleTranslationsEn as en } from "@avuny/contracts/pos-sale"

import { posSaleErrorMessage, posSaleMissingPermission } from "./pos-sale-error"

const copy: Record<string, string> = {
  SALES_ORDER_INSUFFICIENT_STOCK: "Not enough stock to complete the sale",
  POS_SALE_STEP_FAILED: "The sale could not be completed",
  POS_SALE_NO_LINES: "Add at least one item to the sale",
}
const lookup = (code: string) => copy[code]
const fallback = "The sale could not be completed"
const apiError = (code: string, message: string) => ({
  response: { data: { success: false, code, message } },
})

describe("pos sale error message", () => {
  it("renders the written message, not the step code the route puts in `message`", () => {
    const e = apiError("POS_SALE_STEP_FAILED", "SALES_ORDER_INSUFFICIENT_STOCK")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe(
      "Not enough stock to complete the sale"
    )
  })

  it("renders the written message under the compensated wrapper a terminal refusal carries", () => {
    const e = apiError("POS_SALE_COMPENSATED", "SALES_ORDER_INSUFFICIENT_STOCK")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe(
      "Not enough stock to complete the sale"
    )
  })

  it("resolves an invalid sale from its code in both fields", () => {
    const e = apiError("POS_SALE_NO_LINES", "POS_SALE_NO_LINES")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe(
      "Add at least one item to the sale"
    )
  })

  it("falls back to the wrapper copy for a step code with no cashier copy", () => {
    const e = apiError("POS_SALE_STEP_FAILED", "SALES_INVOICE_NUMBER_TAKEN")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe(
      "The sale could not be completed"
    )
  })

  it("never renders a raw code or server prose for an unknown failure", () => {
    expect(
      posSaleErrorMessage(
        apiError("SOME_NEW_CODE", "SOME_NEW_CODE"),
        lookup,
        fallback
      )
    ).toBe(fallback)
    expect(posSaleErrorMessage(new Error("boom"), lookup, fallback)).toBe(
      fallback
    )
    expect(posSaleErrorMessage(undefined, lookup, fallback)).toBe(fallback)
    // Server prose is not copy: it is dropped in favour of the wrapper's own line.
    expect(
      posSaleErrorMessage(
        apiError("POS_SALE_STEP_FAILED", "D1_ERROR: no such table"),
        lookup,
        fallback
      )
    ).toBe("The sale could not be completed")
  })
})

/**
 * #1888: a compensated step that was refused for a missing permission carries `ROLE_PERMISSION_DENIED: ...`
 * in the wrapper's `message`. Before this, the wrapper code won and the cashier saw only "The sale could not
 * be completed and was reversed" under a line telling them to read a reason that was never drawn.
 */
describe("a refused charge that names a missing permission (#1888)", () => {
  const realLookup = (code: string) =>
    (en.errors as Record<string, string>)[code]
  const refusal = apiError(
    "POS_SALE_COMPENSATED",
    "ROLE_PERMISSION_DENIED: You do not have permission to perform this action (missing confirm:sales-order)"
  )

  it("shows the permission sentence instead of the wrapper's vague line", () => {
    expect(
      posSaleErrorMessage(refusal, realLookup, en.errors.POS_SALE_STEP_FAILED)
    ).toBe(en.errors.ROLE_PERMISSION_DENIED)
  })

  it("names the permission the refusal carries, so the register can show it", () => {
    expect(posSaleMissingPermission(refusal)).toBe("confirm:sales-order")
  })

  it("names no permission when the refusal does not", () => {
    expect(
      posSaleMissingPermission(
        apiError(
          "POS_SALE_COMPENSATED",
          "ROLE_PERMISSION_DENIED: You do not have permission to perform this action"
        )
      )
    ).toBeUndefined()
    expect(
      posSaleMissingPermission(
        apiError("POS_SALE_STEP_FAILED", "SALES_ORDER_INSUFFICIENT_STOCK")
      )
    ).toBeUndefined()
    expect(
      posSaleMissingPermission(
        apiError("POS_SALE_COMPENSATED", "SALES_ORDER_INSUFFICIENT_STOCK")
      )
    ).toBeUndefined()
    expect(posSaleMissingPermission(new Error("boom"))).toBeUndefined()
    expect(posSaleMissingPermission(undefined)).toBeUndefined()
  })

  it("keeps the permission reachable for a step code with no copy of its own", () => {
    const e = apiError(
      "POS_SALE_COMPENSATED",
      "ROLE_PERMISSION_DENIED: You do not have permission to perform this action (missing confirm:sales-order)"
    )
    expect(posSaleErrorMessage(e, () => undefined, fallback)).toBe(fallback)
    expect(posSaleMissingPermission(e)).toBe("confirm:sales-order")
  })

  it("has the copy the register needs, in both locales", () => {
    expect(en.ui.permissionDenied).toContain("{permission}")
    // The terminal line no longer sends the cashier to a reason that may not be drawn above it.
    expect(en.ui.terminalHint).not.toMatch(/above/i)
  })
})
