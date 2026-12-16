import { describe, expect, it } from "vitest"

import type { TaxLineStatus } from "./constants.js"
import { documentTaxStatus, taxFigureIsRated } from "./document-status.js"

const line = (documentTaxStatus: TaxLineStatus) => ({ documentTaxStatus })

describe("documentTaxStatus", () => {
  it("is resolved only when every line was classified", () => {
    expect(documentTaxStatus([line("TAX_RESOLVED"), line("TAX_RESOLVED")])).toBe("TAX_RESOLVED")
  })

  it("is not configured when every line lacks configuration", () => {
    expect(documentTaxStatus([line("TAX_NOT_CONFIGURED")])).toBe("TAX_NOT_CONFIGURED")
  })

  it("is not configured when a priced line sits beside an unconfigured one", () => {
    // The tax that was priced is real and still prints; the document says the setup is missing for the rest.
    expect(documentTaxStatus([line("TAX_RESOLVED"), line("TAX_NOT_CONFIGURED")])).toBe(
      "TAX_NOT_CONFIGURED"
    )
  })

  it("is unknown when any line was never recorded, whatever the others say", () => {
    expect(documentTaxStatus([line("TAX_UNKNOWN")])).toBe("TAX_UNKNOWN")
    expect(documentTaxStatus([line("TAX_RESOLVED"), line("TAX_UNKNOWN")])).toBe("TAX_UNKNOWN")
    expect(documentTaxStatus([line("TAX_NOT_CONFIGURED"), line("TAX_UNKNOWN")])).toBe("TAX_UNKNOWN")
  })

  it("never turns an unrecorded line into a configured answer", () => {
    const statuses = documentTaxStatus([
      line("TAX_NOT_CONFIGURED"),
      line("TAX_UNKNOWN"),
      line("TAX_RESOLVED"),
    ])
    expect(statuses).not.toBe("TAX_NOT_CONFIGURED")
    expect(statuses).not.toBe("TAX_RESOLVED")
  })

  it("is unknown for a document with no lines rather than a vacuous resolved", () => {
    expect(documentTaxStatus([])).toBe("TAX_UNKNOWN")
  })
})

describe("taxFigureIsRated", () => {
  it("allows a figure only where the line was classified, so a zero-rated line still prints", () => {
    expect(taxFigureIsRated("TAX_RESOLVED")).toBe(true)
    expect(taxFigureIsRated("TAX_NOT_CONFIGURED")).toBe(false)
    expect(taxFigureIsRated("TAX_UNKNOWN")).toBe(false)
  })
})
