import { describe, expect, it } from "vitest"
import { posSaleErrorMessage } from "./pos-sale-error"

const copy: Record<string, string> = {
  SALES_ORDER_INSUFFICIENT_STOCK: "Not enough stock to complete the sale",
  POS_SALE_STEP_FAILED: "The sale could not be completed",
  POS_SALE_NO_LINES: "Add at least one item to the sale",
}
const lookup = (code: string) => copy[code]
const fallback = "The sale could not be completed"
const apiError = (code: string, message: string) => ({ response: { data: { success: false, code, message } } })

describe("pos sale error message", () => {
  it("renders the written message, not the step code the route puts in `message`", () => {
    const e = apiError("POS_SALE_STEP_FAILED", "SALES_ORDER_INSUFFICIENT_STOCK")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe("Not enough stock to complete the sale")
  })

  it("renders the written message under the compensated wrapper a terminal refusal carries", () => {
    const e = apiError("POS_SALE_COMPENSATED", "SALES_ORDER_INSUFFICIENT_STOCK")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe("Not enough stock to complete the sale")
  })

  it("resolves an invalid sale from its code in both fields", () => {
    const e = apiError("POS_SALE_NO_LINES", "POS_SALE_NO_LINES")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe("Add at least one item to the sale")
  })

  it("falls back to the wrapper copy for a step code with no cashier copy", () => {
    const e = apiError("POS_SALE_STEP_FAILED", "SALES_INVOICE_NUMBER_TAKEN")
    expect(posSaleErrorMessage(e, lookup, fallback)).toBe("The sale could not be completed")
  })

  it("never renders a raw code or server prose for an unknown failure", () => {
    expect(posSaleErrorMessage(apiError("SOME_NEW_CODE", "SOME_NEW_CODE"), lookup, fallback)).toBe(fallback)
    expect(posSaleErrorMessage(new Error("boom"), lookup, fallback)).toBe(fallback)
    expect(posSaleErrorMessage(undefined, lookup, fallback)).toBe(fallback)
  })
})
