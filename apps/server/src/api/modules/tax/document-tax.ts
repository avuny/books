import { and, eq } from "drizzle-orm"
import { taxCodes, type DB } from "@avuny/db"
import {
  resolveLineTaxClassification,
  type RuleCandidate,
  type TaxClassificationOutcome,
  type TaxDocumentType,
} from "@avuny/contracts"
import { getTaxRepository } from "./deps.js"

/**
 * The document-level tax answer, shared by every sales document (#1390, #1041).
 *
 * The classifier answers for a document, not for a line: it reads the organization's active rules and
 * whether any active tax code exists at all, and both class inputs are null because items and
 * categories do not carry a tax class yet (#801's track). So it can say "this organization has no tax
 * configuration" or "this organization is configured and here is the rule that applies", and it cannot
 * say whether one particular line is mapped.
 *
 * That limit is why a line with no code stays untaxed rather than being refused: the document-level
 * answer cannot tell an unmapped line from a deliberately untaxed one, and treating "no code" as
 * unmapped would refuse every legitimately untaxed line. The per-line refusal is #1396, blocked on #801.
 */
export type DocumentTaxResolution =
  | { kind: "TAXED"; taxCodeId: string | null }
  | { kind: "NOT_CONFIGURED" }
  | {
      kind: "INVALID"
      code: "TAX_CLASS_UNRESOLVED" | "TAX_RULE_UNRESOLVED" | "TAX_RULE_INVALID"
    }

export function documentTaxFromClassification(
  outcome: TaxClassificationOutcome
): DocumentTaxResolution {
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

export async function resolveDocumentTax(
  db: DB,
  orgId: string,
  taxDate: string,
  documentType: TaxDocumentType
): Promise<DocumentTaxResolution> {
  const rules = (await getTaxRepository().listActiveRules(
    orgId,
    taxDate
  )) as unknown as RuleCandidate[]
  const [active] = await db
    .select({ id: taxCodes.id })
    .from(taxCodes)
    .where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.status, "ACTIVE")))
    .limit(1)
  const outcome = resolveLineTaxClassification(
    {
      itemClassId: null,
      categoryClassId: null,
      organizationHasTaxConfiguration: Boolean(active),
      context: { direction: "SALES", documentType },
    },
    rules
  )
  return documentTaxFromClassification(outcome)
}
