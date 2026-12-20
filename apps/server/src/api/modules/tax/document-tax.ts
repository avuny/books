import { and, eq, inArray } from "drizzle-orm"
import { itemCategories, items, taxCodes, type DB } from "@avuny/db"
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
      code:
        | "TAX_CLASS_UNRESOLVED"
        | "TAX_RULE_UNRESOLVED"
        | "TAX_RULE_INVALID"
        | "TAX_JURISDICTION_REQUIRED"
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
    case "JURISDICTION_UNKNOWN":
      // A regional rule could answer and the document carries no jurisdiction (#1904). Refused rather than
      // priced by a catch-all: the caller must supply the jurisdiction before this line can be taxed.
      return { kind: "INVALID", code: "TAX_JURISDICTION_REQUIRED" }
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

/**
 * The class a line brings to the classifier (#1396): the item's own class, and its category's class as the
 * second step of the recorded precedence. Subcategories are not walked - the class is read from the item's
 * own category row, so a parent's class never applies to a child's items by inheritance.
 *
 * An item row that cannot be found answers with no class at all rather than throwing: the caller has already
 * validated the item through its own dependency, and inventing a class here would be a guess. No class means
 * the third step (the organization's default rule) answers, which is the same answer such a line got before
 * this column existed.
 */
export type LineTaxContext = {
  rules: RuleCandidate[]
  organizationHasTaxConfiguration: boolean
}

/**
 * Everything the per-line answer needs that is the same for every line of a document (#1396, #1573).
 *
 * The rules and the "does this organization have any active tax code" answer do not depend on the item, so
 * they are read once per document and passed in. Reading them per line would multiply two queries by the line
 * count on the exact path #1573 exists to shrink.
 */
export async function loadLineTaxContext(
  db: DB,
  orgId: string,
  taxDate: string
): Promise<LineTaxContext> {
  const rules = (await getTaxRepository().listActiveRules(
    orgId,
    taxDate
  )) as unknown as RuleCandidate[]
  const [active] = await db
    .select({ id: taxCodes.id })
    .from(taxCodes)
    .where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.status, "ACTIVE")))
    .limit(1)
  return { rules, organizationHasTaxConfiguration: Boolean(active) }
}

/** One item's class and its category's class, as the classifier takes them. */
export type ItemTaxClasses = {
  itemClassId: string | null
  categoryClassId: string | null
}

/**
 * The classes for every line's item in one query. Subcategories are not walked: the class is read from the
 * item's own category row, so a parent's class never applies to a child's items by inheritance. An item that
 * is not found is simply absent from the map, and the classifier answers for it with no class rather than a
 * guess.
 */
export async function loadItemTaxClasses(
  db: DB,
  orgId: string,
  itemIds: readonly string[]
): Promise<Map<string, ItemTaxClasses>> {
  const ids = [...new Set(itemIds)]
  if (ids.length === 0) return new Map()
  const rows = await db
    .select({
      itemId: items.id,
      itemClassId: items.taxClassId,
      categoryClassId: itemCategories.taxClassId,
    })
    .from(items)
    .innerJoin(
      itemCategories,
      and(
        eq(itemCategories.orgId, items.orgId),
        eq(itemCategories.id, items.categoryId)
      )
    )
    .where(and(eq(items.orgId, orgId), inArray(items.id, ids)))
  return new Map<string, ItemTaxClasses>(
    rows.map(
      (r) =>
        [
          r.itemId,
          { itemClassId: r.itemClassId, categoryClassId: r.categoryClassId },
        ] as const
    )
  )
}

/** The per-line answer, with no I/O: the caller has already loaded the context and the classes. */
export function classifyLineTax(
  context: LineTaxContext,
  documentType: TaxDocumentType,
  classes: ItemTaxClasses | undefined
): DocumentTaxResolution {
  const outcome = resolveLineTaxClassification(
    {
      itemClassId: classes?.itemClassId ?? null,
      categoryClassId: classes?.categoryClassId ?? null,
      organizationHasTaxConfiguration: context.organizationHasTaxConfiguration,
      context: { direction: "SALES", documentType },
    },
    context.rules
  )
  return documentTaxFromClassification(outcome)
}

/**
 * Every line's answer for one document, at the cost of three queries no matter how many lines it has
 * (#1396, #1573): the shared context, the classes for all the items, and nothing per line.
 */
export async function resolveLinesTax(
  db: DB,
  orgId: string,
  taxDate: string,
  documentType: TaxDocumentType,
  itemIds: readonly string[]
): Promise<Map<string, DocumentTaxResolution>> {
  const context = await loadLineTaxContext(db, orgId, taxDate)
  const classes = await loadItemTaxClasses(db, orgId, itemIds)
  const answers = new Map<string, DocumentTaxResolution>()
  for (const itemId of new Set(itemIds)) {
    answers.set(
      itemId,
      classifyLineTax(context, documentType, classes.get(itemId))
    )
  }
  return answers
}
