import { useTranslation } from "react-i18next"
import type { TaxDirection } from "@avuny/contracts"

import { useTaxLabels } from "./labels"
import { useTaxRuleCoverage } from "./tax-api"
import { coverageNoticeLines, type CoverageCause } from "./tax-coverage"

/**
 * The signal #1816 asks for: says, in words, why tax cannot resolve on a sale, on the screens where the tax
 * configuration lives, and offers the way to the rule list. Renders nothing at all when there is nothing to
 * say, which is the ordinary state of an organization whose rules can match.
 *
 * Each cause is written out rather than built from a template string, because the i18n keys in this app are
 * typed and a constructed key is not one of them.
 */
export function TaxCoverageNotice({
  orgId,
  direction,
  onReview,
}: {
  orgId: string
  direction: TaxDirection
  onReview: () => void
}) {
  const { t } = useTranslation("tax")
  const labels = useTaxLabels()
  const { coverage } = useTaxRuleCoverage(orgId, direction)
  const lines = coverageNoticeLines(
    coverage,
    labels.directions[direction] ?? direction
  )

  if (lines.length === 0) return null

  const sentence = (
    cause: CoverageCause,
    values: { rules: number; direction: string }
  ) => {
    switch (cause) {
      case "NO_RULE_FOR_DIRECTION":
        return t("coverage.NO_RULE_FOR_DIRECTION", values)
      case "UNREACHABLE_ITEM_CLASS":
        return t("coverage.UNREACHABLE_ITEM_CLASS", values)
      case "UNREACHABLE_PARTY_CLASS":
        return t("coverage.UNREACHABLE_PARTY_CLASS", values)
      case "NO_EFFECTIVE_RATE":
        return t("coverage.NO_EFFECTIVE_RATE", values)
    }
  }

  return (
    <div
      role="status"
      data-testid="tax-coverage-notice"
      className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      <p className="font-medium">{t("coverage.title")}</p>
      <ul className="mt-1 list-disc ps-5">
        {lines.map((line) => (
          <li key={line.cause}>{sentence(line.cause, line.values)}</li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onReview}
        data-testid="tax-coverage-review"
        className="mt-2 font-medium underline underline-offset-2"
      >
        {t("coverage.link")}
      </button>
    </div>
  )
}
