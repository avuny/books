import { describe, expect, it } from "vitest"
import { posSaleTaxStatus, posTaxFromClassification } from "./pos-sale.tax-status.js"
import { POS_SALE_TAX_STATUSES } from "@avuny/contracts/pos-sale"

describe("posTaxFromClassification", () => {
  it("carries a resolved code onto the sale", () => {
    expect(
      posTaxFromClassification({
        kind: "RESOLVED",
        source: "ORGANIZATION_DEFAULT",
        classId: null,
        ruleId: "r1",
        taxCodeId: "code-1",
        taxGroupId: null,
      })
    ).toEqual({ kind: "TAXED", taxCodeId: "code-1" })
  })

  it("allows the sale when the organization has no tax configuration at all", () => {
    expect(posTaxFromClassification({ kind: "NOT_CONFIGURED" })).toEqual({
      kind: "NOT_CONFIGURED",
    })
  })

  it("stops the sale when tax is configured and the line is unmapped", () => {
    expect(
      posTaxFromClassification({
        kind: "CLASS_UNRESOLVED",
        code: "TAX_CLASS_UNRESOLVED",
      })
    ).toEqual({
      kind: "INVALID",
      code: "TAX_CLASS_UNRESOLVED",
    })
    expect(
      posTaxFromClassification({
        kind: "RULE_UNRESOLVED",
        code: "TAX_RULE_UNRESOLVED",
        classId: "c1",
      })
    ).toEqual({
      kind: "INVALID",
      code: "TAX_RULE_UNRESOLVED",
    })
    expect(
      posTaxFromClassification({
        kind: "RULE_INVALID",
        code: "TAX_RULE_INVALID",
        ruleId: "r1",
      })
    ).toEqual({
      kind: "INVALID",
      code: "TAX_RULE_INVALID",
    })
  })
})

describe("posSaleTaxStatus", () => {
  // #1041: a classification write always says what happened. TAX_UNKNOWN exists only for rows the backfill could
  // not decide, so no new sale may ever record it, and nothing may upgrade it to NOT_CONFIGURED on the way out.
  it("records RESOLVED for a resolved code and NOT_CONFIGURED for no configuration, never UNKNOWN", () => {
    expect(posSaleTaxStatus({ kind: "TAXED", taxCodeId: "code-1" })).toBe("TAX_RESOLVED")
    expect(posSaleTaxStatus({ kind: "TAXED", taxCodeId: null })).toBe("TAX_RESOLVED")
    expect(posSaleTaxStatus({ kind: "NOT_CONFIGURED" })).toBe("TAX_NOT_CONFIGURED")
    expect(posSaleTaxStatus({ kind: "NOT_CONFIGURED" })).not.toBe("TAX_UNKNOWN")
  })

  it("only offers statuses that are writable, with UNKNOWN reserved for history", () => {
    expect(POS_SALE_TAX_STATUSES).toContain("TAX_UNKNOWN")
    expect(posSaleTaxStatus({ kind: "TAXED", taxCodeId: null })).not.toBe("TAX_UNKNOWN")
  })
})
