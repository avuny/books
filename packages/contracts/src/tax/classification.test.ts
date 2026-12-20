import { describe, expect, it } from "vitest"
import {
  resolveLineTaxClassification,
  resolveRule,
  TaxClassSource,
  type RuleCandidate,
  type TaxClassificationInput,
} from "./classification.js"

const rule = (
  id: string,
  priority: number,
  over: Partial<RuleCandidate> = {}
): RuleCandidate => ({
  id,
  priority,
  direction: "SALES",
  documentType: "SALES_INVOICE",
  region: null,
  itemClassId: null,
  partyClassId: null,
  resultTaxCodeId: `code-${id}`,
  resultTaxGroupId: null,
  ...over,
})

const input = (
  over: Partial<TaxClassificationInput> = {}
): TaxClassificationInput => ({
  itemClassId: null,
  categoryClassId: null,
  organizationHasTaxConfiguration: true,
  context: { direction: "SALES", documentType: "SALES_INVOICE" },
  ...over,
})

describe("resolveLineTaxClassification precedence", () => {
  it("uses the item's class before the category's", () => {
    const rules = [
      rule("item", 1, { itemClassId: "item-class" }),
      rule("cat", 2, { itemClassId: "cat-class" }),
    ]
    const out = resolveLineTaxClassification(
      input({ itemClassId: "item-class", categoryClassId: "cat-class" }),
      rules
    )
    expect(out).toEqual({
      kind: "RESOLVED",
      source: TaxClassSource.ITEM,
      classId: "item-class",
      ruleId: "item",
      taxCodeId: "code-item",
      taxGroupId: null,
    })
  })

  it("falls back to the category's class when the item carries none", () => {
    const rules = [
      rule("item", 1, { itemClassId: "item-class" }),
      rule("cat", 2, { itemClassId: "cat-class" }),
    ]
    const out = resolveLineTaxClassification(
      input({ categoryClassId: "cat-class" }),
      rules
    )
    expect(out).toMatchObject({
      kind: "RESOLVED",
      source: TaxClassSource.CATEGORY,
      classId: "cat-class",
      ruleId: "cat",
    })
  })

  it("lets an explicit default rule answer when no class is configured anywhere", () => {
    const rules = [
      rule("default", 5),
      rule("item", 1, { itemClassId: "item-class" }),
    ]
    const out = resolveLineTaxClassification(input(), rules)
    expect(out).toMatchObject({
      kind: "RESOLVED",
      source: TaxClassSource.ORGANIZATION_DEFAULT,
      classId: null,
      ruleId: "default",
    })
  })

  it("reports a group result as well as a code result", () => {
    const rules = [
      rule("grp", 1, {
        itemClassId: "item-class",
        resultTaxCodeId: null,
        resultTaxGroupId: "group-1",
      }),
    ]
    const out = resolveLineTaxClassification(
      input({ itemClassId: "item-class" }),
      rules
    )
    expect(out).toMatchObject({
      kind: "RESOLVED",
      taxCodeId: null,
      taxGroupId: "group-1",
    })
  })
})

describe("resolveLineTaxClassification failures", () => {
  it("keeps 'no tax configured at all' apart from 'this line is unmapped'", () => {
    expect(
      resolveLineTaxClassification(
        input({ organizationHasTaxConfiguration: false }),
        []
      )
    ).toEqual({
      kind: "NOT_CONFIGURED",
    })
    expect(resolveLineTaxClassification(input(), [])).toEqual({
      kind: "CLASS_UNRESOLVED",
      code: "TAX_CLASS_UNRESOLVED",
    })
  })

  it("names the class that matched no rule", () => {
    const rules = [rule("other", 1, { itemClassId: "other-class" })]
    expect(
      resolveLineTaxClassification(input({ itemClassId: "item-class" }), rules)
    ).toEqual({
      kind: "RULE_UNRESOLVED",
      code: "TAX_RULE_UNRESOLVED",
      classId: "item-class",
    })
  })

  it("treats a rule that names neither a code nor a group as a defect, not a zero", () => {
    const rules = [
      rule("broken", 1, { resultTaxCodeId: null, resultTaxGroupId: null }),
    ]
    expect(resolveLineTaxClassification(input(), rules)).toEqual({
      kind: "RULE_INVALID",
      code: "TAX_RULE_INVALID",
      ruleId: "broken",
    })
  })

  it("does not let a default rule answer for a line whose item carries a class", () => {
    const rules = [rule("default", 1)]
    expect(
      resolveLineTaxClassification(input({ itemClassId: "item-class" }), rules)
    ).toEqual({
      kind: "RULE_UNRESOLVED",
      code: "TAX_RULE_UNRESOLVED",
      classId: "item-class",
    })
  })

  it("orders candidates by priority inside one step", () => {
    const rules = [
      rule("later", 9, { itemClassId: "item-class" }),
      rule("first", 2, { itemClassId: "item-class" }),
    ]
    expect(
      resolveLineTaxClassification(input({ itemClassId: "item-class" }), rules)
    ).toMatchObject({
      kind: "RESOLVED",
      ruleId: "first",
    })
  })

  it("does not match a party-class rule for a walk-in sale", () => {
    const rules = [rule("business", 1, { partyClassId: "party-class" })]
    expect(resolveLineTaxClassification(input(), rules)).toEqual({
      kind: "CLASS_UNRESOLVED",
      code: "TAX_CLASS_UNRESOLVED",
    })
  })

  it("matches a party-class rule when the buyer's class is known", () => {
    const rules = [rule("business", 1, { partyClassId: "party-class" })]
    const out = resolveLineTaxClassification(
      input({
        context: {
          direction: "SALES",
          documentType: "SALES_INVOICE",
          partyClassId: "party-class",
        },
      }),
      rules
    )
    expect(out).toMatchObject({ kind: "RESOLVED", ruleId: "business" })
  })
})

describe("resolveRule (moved here from the server, behaviour unchanged)", () => {
  it("takes the lowest priority number that matches", () => {
    const rules = [
      rule("r20", 20),
      rule("r10", 10),
      rule("r5", 5, { itemClassId: "cls-1" }),
    ]
    expect(
      resolveRule(rules, { direction: "SALES", documentType: "SALES_INVOICE" })
        ?.id
    ).toBe("r10")
    expect(
      resolveRule(rules, {
        direction: "SALES",
        documentType: "SALES_INVOICE",
        itemClassId: "cls-1",
      })?.id
    ).toBe("r5")
  })

  it("matches a BOTH rule in both directions (#1835)", () => {
    const rules = [rule("both", 1, { direction: "BOTH", documentType: null })]
    expect(
      resolveRule(rules, { direction: "SALES", documentType: "SALES_INVOICE" })
        ?.id
    ).toBe("both")
    expect(
      resolveRule(rules, {
        direction: "PURCHASES",
        documentType: "VENDOR_BILL",
      })?.id
    ).toBe("both")
  })

  it("never matches a condition the context does not carry", () => {
    const rules = [rule("p", 1, { partyClassId: "p" })]
    expect(
      resolveRule(rules, { direction: "SALES", documentType: "SALES_INVOICE" })
    ).toBeNull()
  })
})
