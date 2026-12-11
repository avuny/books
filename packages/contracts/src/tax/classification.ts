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
 * equal the context value, and a context with no value for it does not match.
 */
export function resolveRule<T extends RuleCandidate>(
  rules: readonly T[],
  ctx: RuleContext
): T | null {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority)
  for (const r of sorted) {
    if (r.direction !== null && r.direction !== ctx.direction) continue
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
 * the organization has any tax configuration; this function applies the recorded precedence and reports which
 * step answered.
 */
export function resolveLineTaxClassification<T extends RuleCandidate>(
  input: TaxClassificationInput,
  rules: readonly T[]
): TaxClassificationOutcome {
  const picked =
    input.itemClassId !== null
      ? { classId: input.itemClassId, source: TaxClassSource.ITEM }
      : input.categoryClassId !== null
        ? { classId: input.categoryClassId, source: TaxClassSource.CATEGORY }
        : null

  // No class on the item or its category: an explicit default rule (one with no item class) may still answer,
  // which is the third step of the precedence and not a fallback to zero.
  const hit = resolveRule(rules, {
    ...input.context,
    itemClassId: picked?.classId ?? null,
  })

  if (hit === null) {
    if (picked !== null) {
      return {
        kind: "RULE_UNRESOLVED",
        code: TaxErrorCode.TAX_RULE_UNRESOLVED,
        classId: picked.classId,
      }
    }
    return input.organizationHasTaxConfiguration
      ? { kind: "CLASS_UNRESOLVED", code: TaxErrorCode.TAX_CLASS_UNRESOLVED }
      : { kind: "NOT_CONFIGURED" }
  }

  if (hit.resultTaxCodeId === null && hit.resultTaxGroupId === null) {
    return {
      kind: "RULE_INVALID",
      code: TaxErrorCode.TAX_RULE_INVALID,
      ruleId: hit.id,
    }
  }

  return {
    kind: "RESOLVED",
    source: picked?.source ?? TaxClassSource.ORGANIZATION_DEFAULT,
    classId: picked?.classId ?? null,
    ruleId: hit.id,
    taxCodeId: hit.resultTaxCodeId,
    taxGroupId: hit.resultTaxGroupId,
  }
}
