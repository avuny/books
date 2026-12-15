import type { TaxLineStatus } from "./constants.js"

/**
 * The tax status a document carries, taken from its own lines (#1041).
 *
 * A document is only as recorded as its least recorded line. One line whose status was never written makes the
 * whole document unrecorded, because no sentence on the page can say what happened to that line, so `TAX_UNKNOWN`
 * wins over the other two whatever the rest of the document says.
 *
 * With nothing unrecorded, a single line that was never configured marks the document as not configured, even
 * where other lines were classified. That is not a claim that no tax was priced: the amounts that were priced
 * still print, and the note says the configuration is missing rather than that the tax came to zero.
 *
 * A document with no lines has recorded nothing, so it is `TAX_UNKNOWN` rather than a vacuous "resolved".
 */
export function documentTaxStatus(
  lines: readonly { documentTaxStatus: TaxLineStatus }[]
): TaxLineStatus {
  if (lines.length === 0) return "TAX_UNKNOWN"
  if (lines.some((line) => line.documentTaxStatus === "TAX_UNKNOWN")) return "TAX_UNKNOWN"
  if (lines.some((line) => line.documentTaxStatus === "TAX_NOT_CONFIGURED")) {
    return "TAX_NOT_CONFIGURED"
  }
  return "TAX_RESOLVED"
}

/**
 * Whether a tax figure may be printed as an amount at all. Only a resolved status priced the line, so only then
 * is the figure a rated result. A zero-rated or exempt line is resolved and prints its zero, which is a real
 * answer; an unrecorded or unconfigured line prints no figure, because a zero there would read as a rated zero.
 */
export function taxFigureIsRated(status: TaxLineStatus): boolean {
  return status === "TAX_RESOLVED"
}
