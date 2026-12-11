import type { TaxClassificationOutcome } from "@avuny/contracts/tax"

/**
 * What a quick sale does with the classifier's answer (#1041). The behaviour rests on the proposal recorded in
 * `docs/modules/tax/CLASSIFICATION.md` section 3 and on #1041 (comment 7614216731), which is the reason it is
 * correct and the only reason a reader of this repository can check. The owner confirmed the behaviour as his
 * call; that confirmation is real but is not relied on here, because the citation that used to sit in this
 * comment named a message nobody reading this repository can open. Pure, so the behaviour is testable without
 * a database or a rate.
 *
 *  - the classifier resolved a code: the sale carries it and the documents price it;
 *  - the organization has no tax configuration at all: the sale is allowed and records that state rather
 *    than a zero that looks rated;
 *  - tax is configured and the line is unmapped: the sale stops with the resolver's own code.
 */
export type PosTaxResolution =
  | { kind: "TAXED"; taxCodeId: string | null }
  | { kind: "NOT_CONFIGURED" }
  | {
      kind: "INVALID"
      code: "TAX_CLASS_UNRESOLVED" | "TAX_RULE_UNRESOLVED" | "TAX_RULE_INVALID"
    }

export function posTaxFromClassification(
  outcome: TaxClassificationOutcome
): PosTaxResolution {
  switch (outcome.kind) {
    case "RESOLVED":
      return { kind: "TAXED", taxCodeId: outcome.taxCodeId }
    case "NOT_CONFIGURED":
      return { kind: "NOT_CONFIGURED" }
    case "CLASS_UNRESOLVED":
      return { kind: "INVALID", code: "TAX_CLASS_UNRESOLVED" }
    case "RULE_UNRESOLVED":
      return { kind: "INVALID", code: "TAX_RULE_UNRESOLVED" }
    case "RULE_INVALID":
      return { kind: "INVALID", code: "TAX_RULE_INVALID" }
    default: {
      const unreachable: never = outcome
      throw new Error(
        `unhandled classification outcome: ${JSON.stringify(unreachable)}`
      )
    }
  }
}
