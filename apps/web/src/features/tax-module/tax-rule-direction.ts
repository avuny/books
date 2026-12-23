/**
 * The rule form's direction options (#1835).
 *
 * `BOTH` is deliberately absent: `resolveRule` compares direction as a string, so a rule stored as `BOTH`
 * matches neither sales nor purchases, while a **null** direction is the one value that matches any. The
 * form used to offer `BOTH` and had no way to express null, which is exactly backwards.
 *
 * Nothing here changes the schema, the classifier or a stored row. A rule that already carries `BOTH` keeps
 * it — the form shows it, labelled as matching nothing, so editing a rule never silently rewrites what is
 * stored. Whether those rows are migrated is a decision with a money consequence and is not this form's to
 * make (#1835).
 */

import type { TaxDirection } from "@avuny/contracts"

/** The empty string is "all directions", which the API takes as a null direction. */
export type RuleDirectionValue = "" | TaxDirection

export const RULE_DIRECTION_OPTIONS: readonly RuleDirectionValue[] = [
  "",
  "SALES",
  "PURCHASES",
  "PAYROLL",
]

/**
 * What a new rule starts on. **Sales, not All directions** (agent-022's review of #1836, 7868082037): widening a
 * tax rule's scope by default is a money-affecting decision, and adding the all-directions option is not a reason
 * to make it the default. The option is offered first and is one click away; the default stays what it was.
 */
export const RULE_DIRECTION_DEFAULT: RuleDirectionValue = "SALES"

/** What the form sends: "" becomes null, everything else passes through untouched. */
export function ruleDirectionPayload(
  value: RuleDirectionValue
): TaxDirection | null {
  return value === "" ? null : value
}

/** What the form opens with: a stored null becomes "", and a stored BOTH is preserved so it is not rewritten. */
export function ruleDirectionValue(stored: string | null): RuleDirectionValue {
  if (stored === null) return ""
  if (
    stored === "SALES" ||
    stored === "PURCHASES" ||
    stored === "PAYROLL" ||
    stored === "BOTH"
  ) {
    return stored
  }
  return ""
}

/** The options to render: the normal ones, plus BOTH only when the rule being edited already carries it. */
export function ruleDirectionChoices(
  stored: string | null
): readonly RuleDirectionValue[] {
  const value = ruleDirectionValue(stored)
  return value === "BOTH"
    ? ["", "SALES", "PURCHASES", "PAYROLL", "BOTH"]
    : RULE_DIRECTION_OPTIONS
}
