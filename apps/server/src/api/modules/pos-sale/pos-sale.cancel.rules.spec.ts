import { describe, expect, it } from "vitest"

import { cancelDecision } from "./pos-sale.cancel.rules.js"

// #1613: the register may only cancel a sale whose documents can be reversed, and a second press is a
// no-op success rather than a failure the cashier has to interpret.
describe("whether a sale can be cancelled from the register", () => {
  it("cancels a sale that is still in flight or failed, because its documents can be reversed", () => {
    expect(cancelDecision("PROCESSING")).toBe("CANCEL")
    expect(cancelDecision("FAILED")).toBe("CANCEL")
  })

  it("treats a second cancel as already done, so pressing twice does not read as an error", () => {
    expect(cancelDecision("CANCELLED")).toBe("ALREADY")
  })

  it("refuses a completed sale, which is reversed through its own documents and not from the till", () => {
    expect(cancelDecision("COMPLETED")).toBe("REFUSE")
  })

  it("refuses a sale the system already reversed, so a cancel cannot overwrite that record", () => {
    expect(cancelDecision("COMPENSATED")).toBe("REFUSE")
  })
})
