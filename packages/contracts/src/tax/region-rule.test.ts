import { describe, expect, it } from "vitest"
import {
  resolveLineTaxClassification,
  resolveRule,
  TaxClassSource,
  type RuleCandidate,
} from "./classification.js"
import { TaxErrorCode } from "./errors.js"

/**
 * Region-scoped tax rules (#1904).
 *
 * Two cases, and they are deliberately different in kind:
 *
 * - The first is green and is the fix: when a rule applies only to a region and the document carries no
 *   jurisdiction, the line fails with a named code instead of being priced by whatever catch-all sits below
 *   the regional rule. `classification.ts` already promised "a named outcome instead of null, so a caller
 *   cannot turn 'nothing configured' into a zero by accident"; the silent skip was the one place it broke
 *   that promise.
 *
 * - The second is RED until the jurisdiction source is wired. It states that once the caller supplies the
 *   document's jurisdiction, the regional rule answers. It is a normal `it` rather than `it.fails` because
 *   `scripts/check-test-assertions.mjs` forbids inverting what green means (#1510), so this file is red by
 *   design until the source lands, and it merges with that change rather than before it.
 */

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

/**
 * The rules a merchant sets up: an Egypt-only rate for the standard class, and a general rate for the
 * same class everywhere else. Two rules, one class, priority decides which answers an Egyptian line.
 */
const egyptRule = rule("egypt-vat", 0, {
  region: "EG",
  itemClassId: "vat-standard",
})
const generalRule = rule("general-vat", 10, {
  region: null,
  itemClassId: "vat-standard",
})

/**
 * The context the only two production call sites build today:
 * apps/server/src/api/modules/tax/document-tax.ts:75 and :177 pass `{ direction, documentType }`.
 */
const productionContext = {
  direction: "SALES" as const,
  documentType: "SALES_INVOICE" as const,
}

describe("region-scoped tax rules (#1904)", () => {
  it("a regional rule with no jurisdiction available fails with a named code, not the catch-all", () => {
    const outcome = resolveLineTaxClassification(
      {
        itemClassId: "vat-standard",
        categoryClassId: null,
        organizationHasTaxConfiguration: true,
        context: productionContext,
      },
      [egyptRule, generalRule]
    )

    // The answer exists and cannot be evaluated: that is an error, not a licence to price at `general-vat`.
    expect(outcome).toEqual({
      kind: "JURISDICTION_UNKNOWN",
      code: TaxErrorCode.TAX_JURISDICTION_REQUIRED,
      ruleIds: ["egypt-vat"],
    })
  })

  it("once a jurisdiction is supplied, the Egypt rule answers the Egyptian line", () => {
    const outcome = resolveLineTaxClassification(
      {
        itemClassId: "vat-standard",
        categoryClassId: null,
        organizationHasTaxConfiguration: true,
        // What the fix supplies: the document's jurisdiction, from whichever source the owner chose.
        context: { ...productionContext, region: "EG" },
      },
      [egyptRule, generalRule]
    )

    expect(outcome).toMatchObject({
      kind: "RESOLVED",
      source: TaxClassSource.ITEM,
      ruleId: "egypt-vat",
      taxCodeId: "code-egypt-vat",
    })
  })

  it("the resolver itself is not at fault: with a region it prefers the regional rule", () => {
    const hit = resolveRule([egyptRule, generalRule], {
      ...productionContext,
      // `resolveLineTaxClassification` injects the class it is answering for into the context; a direct
      // call has to do the same, or a rule that names an item class is skipped for want of a class.
      itemClassId: "vat-standard",
      region: "EG",
    })

    expect(hit?.id).toBe("egypt-vat")
  })
})
