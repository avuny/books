import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { documentTaxStatus, type TaxLineStatus } from "@avuny/contracts"

import { resources } from "../../../i18n/resources"

type Locale = "en" | "ar"

// The invoice follows the page direction and prints in Arabic too, so an English-only proof would leave an Arabic
// invoice showing a raw key. The mock resolves keys through the shipped resources for that locale.
const state = vi.hoisted(() => ({ locale: "en" as "en" | "ar" }))

function translate(locale: Locale, key: string): string {
  let node: unknown = resources[locale]["sales-invoice"]
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return key
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === "string" ? node : key
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translate(state.locale, key),
    i18n: { dir: () => (state.locale === "ar" ? "rtl" : "ltr"), language: state.locale },
  }),
}))

import { InvoiceTaxStatusNote, NO_TAX_FIGURE, taxFigure } from "./tax-status"

const money = (value: string) => `${value} EGP`

function note(status: TaxLineStatus): string {
  return renderToString(<InvoiceTaxStatusNote status={status} />)
}

describe("the tax figure an invoice prints", () => {
  it("prints the amount of a classified line, including a legitimate zero", () => {
    expect(taxFigure("TAX_RESOLVED", "1400", money)).toBe("1400 EGP")
    expect(taxFigure("TAX_RESOLVED", "0", money)).toBe("0 EGP")
  })

  it("prints no figure where the tax was never configured, rather than a rated zero", () => {
    expect(taxFigure("TAX_NOT_CONFIGURED", "0", money)).toBe(NO_TAX_FIGURE)
    expect(taxFigure("TAX_NOT_CONFIGURED", "0", money)).not.toContain("0")
  })

  it("prints no figure where the status was never recorded", () => {
    expect(taxFigure("TAX_UNKNOWN", "0", money)).toBe(NO_TAX_FIGURE)
  })
})

describe("the note an invoice prints", () => {
  it("says nothing on a fully classified document", () => {
    expect(note("TAX_RESOLVED")).toBe("")
  })

  it("says the tax is not configured, in the receipt's words", () => {
    const html = note("TAX_NOT_CONFIGURED")
    expect(html).toContain("Tax not configured")
    expect(html).not.toContain("0.00")
  })

  it("says the status was never recorded, and never calls it not configured", () => {
    const html = note("TAX_UNKNOWN")
    expect(html).toContain("Tax status not recorded")
    expect(html).not.toContain("not configured")
  })

  it("prints in Arabic rather than falling back to a key", () => {
    state.locale = "ar"
    try {
      expect(note("TAX_NOT_CONFIGURED")).toContain("الضريبة غير مُعدَّة")
      expect(note("TAX_UNKNOWN")).toContain("حالة الضريبة غير مسجّلة")
    } finally {
      state.locale = "en"
    }
  })
})

describe("an invoice raised from a historical order", () => {
  // The constraint this test exists for: the order line was backfilled to TAX_UNKNOWN, the invoice line inherited
  // it, and the printed text must claim neither configuration nor a zero.
  const lines = [
    { name: "Backfilled item", documentTaxStatus: "TAX_UNKNOWN" as TaxLineStatus, taxAmount: "0" },
    { name: "Classified item", documentTaxStatus: "TAX_RESOLVED" as TaxLineStatus, taxAmount: "1400" },
  ]

  it("is unrecorded as a document even where one line was classified", () => {
    expect(documentTaxStatus(lines)).toBe("TAX_UNKNOWN")
  })

  it("claims neither configuration nor a rated zero, and still prints the amount it does hold", () => {
    const status = documentTaxStatus(lines)
    const html = renderToString(<InvoiceTaxStatusNote status={status} />)
    expect(html).toContain("Tax status not recorded")
    expect(html).not.toContain("Tax not configured")

    const cells = lines.map((line) => taxFigure(line.documentTaxStatus, line.taxAmount, money))
    expect(cells).toEqual([NO_TAX_FIGURE, "1400 EGP"])
    expect(cells[0]).not.toBe("0 EGP")
  })
})
