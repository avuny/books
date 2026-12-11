import { describe, expect, it } from "vitest"
import { posTaxFromClassification } from "./pos-sale.tax-status.js"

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
