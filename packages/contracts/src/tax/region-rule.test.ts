import { describe, expect, it } from "vitest"
import {
  resolveLineTaxClassification,
  resolveRule,
  TaxClassSource,
  type RuleCandidate,
} from "./classification.js"

/**
 * Pins a live defect (#1904). This file asserts the behaviour we want, in a form that is green today and
 * red the moment the defect is fixed: the first case is `it.fails`, so it passes only while a region-scoped
 * rule is still unreachable from a document. When a jurisdiction reaches the resolver, that case starts
 * passing, `it.fails` turns the suite red, and the flip to a plain `it` is the fix's own evidence.
 *
 * Read a green run as "the defect is still there", never as "the catch-all pricing is approved".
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
 * The context the only two production call sites build:
 * apps/server/src/api/modules/tax/document-tax.ts:75 and :177 pass `{ direction, documentType }`.
 */
const productionContext = {
  direction: "SALES" as const,
  documentType: "SALES_INVOICE" as const,
}

describe("region-scoped tax rules (#1904)", () => {
  it.fails(
    "an Egyptian line is priced by the Egypt rule, not the general one",
    () => {
      const outcome = resolveLineTaxClassification(
        {
          itemClassId: "vat-standard",
          categoryClassId: null,
          organizationHasTaxConfiguration: true,
          context: productionContext,
        },
        [egyptRule, generalRule]
      )

      // What the merchant configured and what the document is: the Egypt rule answers.
      expect(outcome).toMatchObject({
        kind: "RESOLVED",
        source: TaxClassSource.ITEM,
        ruleId: "egypt-vat",
        taxCodeId: "code-egypt-vat",
      })
    }
  )

  it("the resolver honours a region when a caller supplies one", () => {
    const hit = resolveRule([egyptRule, generalRule], {
      ...productionContext,
      // `resolveLineTaxClassification` injects the class it is answering for into the context; a direct
      // call has to do the same, or a rule that names an item class is skipped for want of a class.
      itemClassId: "vat-standard",
      region: "EG",
    })

    // The resolver is not at fault: with a region in the context the Egypt rule wins. The gap is that no
    // production caller passes one, so this branch is dead until #1904 is fixed.
    expect(hit?.id).toBe("egypt-vat")
  })
})
