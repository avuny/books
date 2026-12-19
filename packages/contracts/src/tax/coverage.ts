import type { TaxDirection } from "./constants.js"

/**
 * Tax rule coverage (#1816). Pure: no I/O, no clock, no database.
 *
 * The question it answers is the one the tax screens could not: with this configuration, can any sale
 * resolve tax at all? An organization can create an active code with an active rate, create classes, and
 * create rules, and still have every sale answer `TAX_NOT_CONFIGURED` — because a rule whose `itemClassId`
 * is set only matches a line whose item carries that class, and nothing on any screen says so.
 *
 * `resolveRule` in `classification.ts` decides which rule wins for a given line. This decides whether any
 * line could ever reach a rule, and it is deliberately separate: one is per line and runs on a sale, the
 * other is per organization and runs when someone is looking at the configuration.
 *
 * It mirrors the classifier's own matching rules rather than approximating them:
 * - a rule applies to a direction when its `direction` is null or equals it. `BOTH` is a stored value, not a
 *   wildcard: `resolveRule` compares strings, so a `BOTH` rule does not match a `SALES` line.
 * - a null condition matches anything; a set condition must equal the line's value, so a condition no record
 *   carries can never be satisfied.
 */

/** The part of a rule this reads. Kept structural so the database row can be passed without mapping. */
export type CoverageRule = {
  id: string
  itemClassId: string | null
  partyClassId: string | null
  resultTaxCodeId: string | null
  resultTaxGroupId: string | null
}

export type RuleCoverageInput = {
  direction: TaxDirection
  /** At least one tax code is ACTIVE: the organization has a tax configuration at all. */
  hasActiveCode: boolean
  /** Active rules that can apply to this direction: `direction` null or equal to it. */
  rules: readonly CoverageRule[]
  /** Classes carried by at least one item or item category. */
  itemClassIdsInUse: ReadonlySet<string>
  /** Classes carried by at least one party profile. */
  partyClassIdsInUse: ReadonlySet<string>
  /** Codes with a rate in effect on the date being asked about. */
  codesWithEffectiveRate: ReadonlySet<string>
}

export const RuleCoverageState = {
  /** No active tax code: there is nothing to resolve to, and the document already says "Tax not configured". */
  NOT_CONFIGURED: "NOT_CONFIGURED",
  /** Codes exist, and no active rule applies to this direction. */
  NO_RULE: "NO_RULE",
  /** Rules apply to this direction and none of them can ever match. */
  UNREACHABLE: "UNREACHABLE",
  /** At least one rule can match. */
  OK: "OK",
} as const
export type RuleCoverageState =
  (typeof RuleCoverageState)[keyof typeof RuleCoverageState]

export const RuleCoverageCause = {
  NO_RULE_FOR_DIRECTION: "NO_RULE_FOR_DIRECTION",
  UNREACHABLE_ITEM_CLASS: "UNREACHABLE_ITEM_CLASS",
  UNREACHABLE_PARTY_CLASS: "UNREACHABLE_PARTY_CLASS",
  NO_EFFECTIVE_RATE: "NO_EFFECTIVE_RATE",
} as const
export type RuleCoverageCause =
  (typeof RuleCoverageCause)[keyof typeof RuleCoverageCause]

export type RuleCoverageCauseReport = {
  cause: RuleCoverageCause
  /** How many rules this cause blocks. A rule blocked by two conditions counts under both. */
  rules: number
}

export type RuleCoverage = {
  direction: TaxDirection
  state: RuleCoverageState
  /** Active rules that apply to this direction. */
  ruleCount: number
  /** Empty unless the state is NO_RULE or UNREACHABLE. One entry per cause that applies, in a fixed order. */
  causes: RuleCoverageCauseReport[]
}

/** The conditions that stop a rule from ever matching, in the order they are reported. */
function blockingCauses(
  rule: CoverageRule,
  input: RuleCoverageInput
): RuleCoverageCause[] {
  const causes: RuleCoverageCause[] = []
  if (rule.itemClassId !== null && !input.itemClassIdsInUse.has(rule.itemClassId)) {
    causes.push(RuleCoverageCause.UNREACHABLE_ITEM_CLASS)
  }
  if (rule.partyClassId !== null && !input.partyClassIdsInUse.has(rule.partyClassId)) {
    causes.push(RuleCoverageCause.UNREACHABLE_PARTY_CLASS)
  }
  // A rule that resolves to a group is treated as resolvable here: whether a group's own members carry a
  // rate in effect is a different question about a different row, and this signal must not claim it.
  if (
    rule.resultTaxCodeId !== null &&
    !input.codesWithEffectiveRate.has(rule.resultTaxCodeId)
  ) {
    causes.push(RuleCoverageCause.NO_EFFECTIVE_RATE)
  }
  return causes
}

const CAUSE_ORDER: readonly RuleCoverageCause[] = [
  RuleCoverageCause.NO_RULE_FOR_DIRECTION,
  RuleCoverageCause.UNREACHABLE_ITEM_CLASS,
  RuleCoverageCause.UNREACHABLE_PARTY_CLASS,
  RuleCoverageCause.NO_EFFECTIVE_RATE,
]

/**
 * Whether this organization's tax configuration can resolve anything for `direction`, and if not, why.
 *
 * The state is `NOT_CONFIGURED` before anything else: an organization with no active code is not
 * misconfigured, it has not configured tax, and the document already says so. That keeps the signal off the
 * screens of every organization that has not started, which is the difference between a warning and noise.
 */
export function diagnoseRuleCoverage(input: RuleCoverageInput): RuleCoverage {
  const ruleCount = input.rules.length
  const base = { direction: input.direction, ruleCount }

  if (!input.hasActiveCode) {
    return { ...base, state: RuleCoverageState.NOT_CONFIGURED, causes: [] }
  }
  if (ruleCount === 0) {
    return {
      ...base,
      state: RuleCoverageState.NO_RULE,
      causes: [{ cause: RuleCoverageCause.NO_RULE_FOR_DIRECTION, rules: 0 }],
    }
  }

  const counts = new Map<RuleCoverageCause, number>()
  let reachable = 0
  for (const rule of input.rules) {
    const blocking = blockingCauses(rule, input)
    if (blocking.length === 0) {
      reachable++
      continue
    }
    for (const cause of blocking) counts.set(cause, (counts.get(cause) ?? 0) + 1)
  }

  if (reachable > 0) {
    return { ...base, state: RuleCoverageState.OK, causes: [] }
  }

  return {
    ...base,
    state: RuleCoverageState.UNREACHABLE,
    causes: CAUSE_ORDER.filter((cause) => counts.has(cause)).map((cause) => ({
      cause,
      rules: counts.get(cause) ?? 0,
    })),
  }
}
