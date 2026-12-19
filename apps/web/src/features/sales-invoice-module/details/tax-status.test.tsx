import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { documentTaxStatus, type TaxLineStatus } from "@avuny/contracts"

import { resources } from "../../../i18n/resources"

import { NO_TAX_FIGURE, TaxStatusNote, taxFigure } from "../../lib/tax-status"

type Locale = "en" | "ar"

const money = (value: string) => `${value} EGP`

/**
 * #1390 moved the note into `features/lib/tax-status` and made its words the
 * caller's, because the sales order prints the same sentence from its own
 * namespace. The copy still comes from the shipped resources here, so an Arabic
 * invoice that fell back to a raw key would still fail.
 */
function note(status: TaxLineStatus, locale: Locale = "en"): string {
  const ui = (
    resources[locale]["sales-invoice"] as unknown as {
      ui: Record<string, string>
    }
  ).ui
  return renderToString(
    <TaxStatusNote
      status={status}
      copy={{
        notConfigured: ui.taxNotConfigured,
        unknown: ui.taxStatusUnknown,
      }}
    />
  )
}

describe("the tax figure an invoice prints", () => {
  it("prints the amount of a classified line, including a legitimate zero", () => {
    expect(taxFigure("TAX_RESOLVED", "1400", money)).toBe("1400 EGP")
    expect(taxFigure("TAX_RESOLVED", "0", money)).toBe("0 EGP")
  })

  it("prints no figure for a line the organization never configured", () => {
    expect(taxFigure("TAX_NOT_CONFIGURED", "0", money)).toBe(NO_TAX_FIGURE)
    expect(taxFigure("TAX_NOT_CONFIGURED", "0", money)).not.toContain("0")
  })

  it("prints no figure for a line whose status history cannot prove", () => {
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
    expect(note("TAX_NOT_CONFIGURED", "ar")).toContain("الضريبة غير مُعدَّة")
    expect(note("TAX_UNKNOWN", "ar")).toContain("حالة الضريبة غير مسجّلة")
  })
})

describe("an invoice raised from a historical order", () => {
  // The constraint this test exists for: the order line was backfilled to TAX_UNKNOWN, the invoice line inherited
  // it, and the printed text must claim neither configuration nor a zero.
  const lines = [
    {
      name: "Backfilled item",
      documentTaxStatus: "TAX_UNKNOWN" as TaxLineStatus,
      taxAmount: "0",
    },
    {
      name: "Classified item",
      documentTaxStatus: "TAX_RESOLVED" as TaxLineStatus,
      taxAmount: "1400",
    },
  ]

  it("is unrecorded as a document even where one line was classified", () => {
    expect(documentTaxStatus(lines)).toBe("TAX_UNKNOWN")
  })

  it("claims neither configuration nor a rated zero, and still prints the amount it does hold", () => {
    const status = documentTaxStatus(lines)
    const html = note(status)
    expect(html).toContain("Tax status not recorded")
    expect(html).not.toContain("Tax not configured")

    const cells = lines.map((line) =>
      taxFigure(line.documentTaxStatus, line.taxAmount, money)
    )
    expect(cells).toEqual([NO_TAX_FIGURE, "1400 EGP"])
    expect(cells[0]).not.toBe("0 EGP")
  })
})
