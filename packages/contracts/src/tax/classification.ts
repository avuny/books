import type { TaxDirection, TaxDocumentType } from "./constants.js"
import { TaxErrorCode } from "./errors.js"

/**
 * Tax classification resolution (#1041). Pure: no I/O, no clock, no database, and no rate. It answers one
 * question per line - which tax code or group applies - and it answers it with a named outcome instead of
 * `null`, so a caller cannot turn "nothing configured" into a zero by accident.
 *
 * Precedence is recorded in docs/modules/tax/CLASSIFICATION.md: the item's class, then the item's category
 * class, then the organization's explicit default rule, then a named failure. Nothing here decides what a
 * caller does with `NOT_CONFIGURED`: that is the open question on #1206, and this module deliberately keeps
 * the two outcomes apart so the caller has to say which it means.
 */

export type RuleCandidate = {
  id: string
  priority: number
  direction: string | null
  documentType: string | null
  region: string | null
  itemClassId: string | null
  partyClassId: string | null
  resultTaxCodeId: string | null
  resultTaxGroupId: string | null
}

export type RuleContext = {
  direction: TaxDirection
  documentType: TaxDocumentType
  region?: string | null
  itemClassId?: string | null
  partyClassId?: string | null
}

/**
 * First match wins, by ascending priority. A null condition matches anything. A condition that is set must
 * equal the context value, and a context with no value for it does not match. Direction `BOTH` is a wildcard
 * too (#1835): it means both directions everywhere else in this module, so a rule stored as `BOTH` applies
 * to sales and purchases alike rather than to neither.
 */
export function resolveRule<T extends RuleCandidate>(
  rules: readonly T[],
  ctx: RuleContext
): T | null {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority)
  for (const r of sorted) {
    if (r.direction !== null && r.direction !== "BOTH" && r.direction !== ctx.direction) continue
    if (r.documentType !== null && r.documentType !== ctx.documentType) continue
    if (r.region !== null && r.region !== (ctx.region ?? null)) continue
    if (r.itemClassId !== null && r.itemClassId !== (ctx.itemClassId ?? null))
      continue
    if (
      r.partyClassId !== null &&
      r.partyClassId !== (ctx.partyClassId ?? null)
    )
      continue
    return r
  }
  return null
}

/** Where the class that drove the match came from. */
export const TaxClassSource = {
  ITEM: "ITEM",
  CATEGORY: "CATEGORY",
  ORGANIZATION_DEFAULT: "ORGANIZATION_DEFAULT",
} as const
export type TaxClassSource =
  (typeof TaxClassSource)[keyof typeof TaxClassSource]

export type TaxClassificationOutcome =
  | {
      kind: "RESOLVED"
      source: TaxClassSource
      classId: string | null
      ruleId: string
      taxCodeId: string | null
      taxGroupId: string | null
    }
  /** The organization has no tax configuration at all. What a caller does with this is an open decision. */
  | { kind: "NOT_CONFIGURED" }
  /** Tax is configured, and this line matches no class: the item and its category carry none, and no default rule matched. */
  | { kind: "CLASS_UNRESOLVED"; code: typeof TaxErrorCode.TAX_CLASS_UNRESOLVED }
  /** The line has a class and no rule matches it. */
  | {
      kind: "RULE_UNRESOLVED"
      code: typeof TaxErrorCode.TAX_RULE_UNRESOLVED
      classId: string
    }
  /** A rule matched and names neither a code nor a group: a data defect, never a zero. */
  | {
      kind: "RULE_INVALID"
      code: typeof TaxErrorCode.TAX_RULE_INVALID
      ruleId: string
    }

export type TaxClassificationInput = {
  /** The class on the item itself, if any. */
  itemClassId: string | null
  /** The class on the item's category, if any. */
  categoryClassId: string | null
  /** Whether this organization has any tax configuration at all (at least one ACTIVE tax code, class or rule). */
  organizationHasTaxConfiguration: boolean
  /** Rule matching context: direction, document type, region, party class. The item class comes from precedence. */
  context: Omit<RuleContext, "itemClassId">
}

/**
 * Resolve one line's tax classification. The caller supplies the item's class, its category's class, and whether
 * the organization has any tax configuration; this function applies the recorded precedence and reports the step
 * that answered.
 *
 * The steps are applied in order and a step that finds a class does not fall through to a later one: an item whose
 * class matches no rule fails with `RULE_UNRESOLVED` rather than quietly inheriting the category's class or the
 * organization default. Within a step, rule priority orders the candidates.
 */
export function resolveLineTaxClassification<T extends RuleCandidate>(
  input: TaxClassificationInput,
  rules: readonly T[]
): TaxClassificationOutcome {
  const context = { ...input.context }

  if (input.itemClassId !== null) {
    return answer(input.itemClassId, TaxClassSource.ITEM, rules, context)
  }
  if (input.categoryClassId !== null) {
    return answer(
      input.categoryClassId,
      TaxClassSource.CATEGORY,
      rules,
      context
    )
  }

  // No class anywhere: an explicit default rule (one with no item class) is the third step, and it is a rule
  // rather than a class, so it answers directly.
  const fallback = resolveRule(withoutItemClass(rules), {
    ...context,
    itemClassId: null,
  })
  if (fallback !== null)
    return resolved(fallback, TaxClassSource.ORGANIZATION_DEFAULT, null)
  return input.organizationHasTaxConfiguration
    ? { kind: "CLASS_UNRESOLVED", code: TaxErrorCode.TAX_CLASS_UNRESOLVED }
    : { kind: "NOT_CONFIGURED" }
}

/**
 * The rules that can answer for one class: only those that name it. A rule with no item class is the
 * organization default and belongs to the third step, so it does not answer for a line that carries a class -
 * otherwise a low-priority catch-all would silently outrank the class the item declares.
 */
const forClass = <T extends RuleCandidate>(
  rules: readonly T[],
  classId: string
): T[] => rules.filter((r) => r.itemClassId === classId)

/** The rules that can answer when no class is configured: only those that name no item class. */
const withoutItemClass = <T extends RuleCandidate>(rules: readonly T[]): T[] =>
  rules.filter((r) => r.itemClassId === null)

function answer<T extends RuleCandidate>(
  classId: string,
  source: TaxClassSource,
  rules: readonly T[],
  context: Omit<RuleContext, "itemClassId">
): TaxClassificationOutcome {
  const hit = resolveRule(forClass(rules, classId), {
    ...context,
    itemClassId: classId,
  })
  if (hit === null)
    return {
      kind: "RULE_UNRESOLVED",
      code: TaxErrorCode.TAX_RULE_UNRESOLVED,
      classId,
    }
  return resolved(hit, source, classId)
}

function resolved<T extends RuleCandidate>(
  hit: T,
  source: TaxClassSource,
  classId: string | null
): TaxClassificationOutcome {
  if (hit.resultTaxCodeId === null && hit.resultTaxGroupId === null) {
    return {
      kind: "RULE_INVALID",
      code: TaxErrorCode.TAX_RULE_INVALID,
      ruleId: hit.id,
    }
  }
  return {
    kind: "RESOLVED",
    source,
    classId,
    ruleId: hit.id,
    taxCodeId: hit.resultTaxCodeId,
    taxGroupId: hit.resultTaxGroupId,
  }
}
