import { describe, expect, it } from "vitest"
import { TaxErrorCode } from "@avuny/contracts"
import { documentTaxFromClassification } from "./document-tax.js"

/**
 * The document layer's reading of the classifier (#1904). Pure: the classification outcome in, the document
 * resolution out, no database and no rate.
 */
describe("documentTaxFromClassification", () => {
  it("refuses a line whose regional rule has no jurisdiction to compare against", () => {
    const resolution = documentTaxFromClassification({
      kind: "JURISDICTION_UNKNOWN",
      code: TaxErrorCode.TAX_JURISDICTION_REQUIRED,
      ruleIds: ["egypt-vat"],
    })

    // Refused, not priced by a catch-all: the caller has to supply the jurisdiction before this line can be taxed.
    expect(resolution).toEqual({
      kind: "INVALID",
      code: "TAX_JURISDICTION_REQUIRED",
    })
  })

  it("still taxes a resolved line", () => {
    const resolution = documentTaxFromClassification({
      kind: "RESOLVED",
      source: "ITEM",
      classId: "vat-standard",
      ruleId: "general-vat",
      taxCodeId: "code-general-vat",
      taxGroupId: null,
    })

    expect(resolution).toEqual({ kind: "TAXED", taxCodeId: "code-general-vat" })
  })
})
