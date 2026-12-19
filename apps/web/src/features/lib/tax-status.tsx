import { taxFigureIsRated, type TaxLineStatus } from "@avuny/contracts"

/** Printed where no tax figure is a rated result, so a page never shows a zero that reads as "tax came to nothing". */
export const NO_TAX_FIGURE = "\u2014"

/**
 * The tax figure for a document or a line (#1041). A classified line prints its
 * amount, including a legitimate zero from a zero-rated or exempt code. An
 * unconfigured or unrecorded line prints no figure at all.
 */
export function taxFigure(
  status: TaxLineStatus,
  amount: string,
  money: (value: string) => string
): string {
  return taxFigureIsRated(status) ? money(amount) : NO_TAX_FIGURE
}

/**
 * The sentence that goes with a document whose tax was not fully classified
 * (#1390). Nothing prints for a resolved document, because there is nothing to
 * explain.
 *
 * The words are the caller's, not this component's: the invoice and the sales
 * order each read their own namespace, and both locales carry the same
 * sentences, so a customer reading either document reads the same thing.
 */
export function TaxStatusNote({
  status,
  copy,
}: {
  status: TaxLineStatus
  copy: { notConfigured: string; unknown: string }
}) {
  if (status === "TAX_RESOLVED") return null
  return (
    <span className="text-xs text-muted-foreground">
      {status === "TAX_UNKNOWN" ? copy.unknown : copy.notConfigured}
    </span>
  )
}
