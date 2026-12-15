import { describe, expect, it } from "vitest"
import { posSaleDocumentId } from "./pos-sale.document-id.js"

/**
 * The derivation is the whole guarantee (#1549 review): the step's document id has to be the same on every
 * attempt with no stored state, and different for every step and every sale. If any of these fail, a retry
 * after a lost recording computes a new id and posts a second document.
 */
describe("posSaleDocumentId", () => {
  const sale = "3f2b9c1e-6a4d-4b7e-9f10-1c2d3e4f5a6b"

  it("is the same value on every attempt, without anything stored", () => {
    expect(posSaleDocumentId(sale, "ORDER")).toBe(posSaleDocumentId(sale, "ORDER"))
  })

  it("is a valid uuid", () => {
    expect(posSaleDocumentId(sale, "ORDER")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it("differs for every step of the same sale", () => {
    const ids = (["ORDER", "DELIVERY", "INVOICE", "PAYMENT"] as const).map((step) => posSaleDocumentId(sale, step))
    expect(new Set(ids).size).toBe(4)
  })

  it("differs between two sales", () => {
    const other = "11111111-2222-4333-8444-555555555555"
    expect(posSaleDocumentId(sale, "ORDER")).not.toBe(posSaleDocumentId(other, "ORDER"))
  })
})
