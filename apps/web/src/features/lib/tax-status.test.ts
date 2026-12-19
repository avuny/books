/**
 * #1390: the sales order says what its tax classification did, in the same
 * words the invoice already uses.
 *
 * The document-level figure is the part that was silent: an order whose lines
 * were never classified printed `0.00` and nothing else, which reads as "tax
 * came to nothing" rather than "tax was never configured".
 */
import salesOrderEn from "../../../../../packages/contracts/src/sales-order/locales/en.json?raw"
import salesOrderAr from "../../../../../packages/contracts/src/sales-order/locales/ar.json?raw"
import salesInvoiceEn from "../../../../../packages/contracts/src/sales-invoice/locales/en.json?raw"
import salesInvoiceAr from "../../../../../packages/contracts/src/sales-invoice/locales/ar.json?raw"

import { describe, expect, it } from "vitest"

import { NO_TAX_FIGURE, taxFigure } from "./tax-status.js"

const money = (value: string) => `${value} EGP`
const copy = (raw: string) =>
  (
    JSON.parse(raw) as {
      ui: { taxNotConfigured: string; taxStatusUnknown: string }
    }
  ).ui

describe("taxFigure (#1041, reused by the sales order in #1390)", () => {
  it("prints the amount when the line was classified", () => {
    expect(taxFigure("TAX_RESOLVED", "1400", money)).toBe("1400 EGP")
  })

  it("prints no figure when the classification did not happen", () => {
    expect(taxFigure("TAX_NOT_CONFIGURED", "0", money)).toBe(NO_TAX_FIGURE)
    expect(taxFigure("TAX_UNKNOWN", "0", money)).toBe(NO_TAX_FIGURE)
  })
})

describe("the order and the invoice explain a missing classification in the same words (#1390)", () => {
  for (const locale of ["en", "ar"] as const) {
    it(`${locale}: both documents carry the same two sentences`, () => {
      const order = copy(locale === "en" ? salesOrderEn : salesOrderAr)
      const invoice = copy(locale === "en" ? salesInvoiceEn : salesInvoiceAr)
      expect(order.taxNotConfigured).toBe(invoice.taxNotConfigured)
      expect(order.taxStatusUnknown).toBe(invoice.taxStatusUnknown)
      expect(order.taxNotConfigured.length).toBeGreaterThan(0)
      expect(order.taxStatusUnknown.length).toBeGreaterThan(0)
    })
  }
})
