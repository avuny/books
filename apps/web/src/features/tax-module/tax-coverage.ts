import type { TaxRuleCoverage } from "./types"

/**
 * Turns a coverage result into the causes the tax screens name (#1816).
 *
 * Pure and separate from the component for one reason: whether the signal appears at all is the part worth
 * testing, and a component that needs a DOM to answer that is a test nobody runs. The component renders
 * `null` when this returns nothing, so "no signal" is this function returning `[]`.
 *
 * It returns the cause and its values, never a sentence: the words live in the tax locale files under
 * `coverage`, and the component writes each key out literally because the i18n keys here are typed.
 */
export type CoverageCause = TaxRuleCoverage["causes"][number]["cause"]

export type CoverageLine = {
  cause: CoverageCause
  values: { rules: number; direction: string }
}

export function coverageNoticeLines(
  coverage: TaxRuleCoverage | null | undefined,
  directionLabel: string
): CoverageLine[] {
  if (!coverage) return []
  // Nothing configured is not misconfigured: the document already says "Tax not configured", and a warning
  // on every organization that has not started is noise rather than a signal.
  if (coverage.state === "OK" || coverage.state === "NOT_CONFIGURED") return []
  return coverage.causes.map((cause) => ({
    cause: cause.cause,
    values: { rules: cause.rules, direction: directionLabel },
  }))
}
