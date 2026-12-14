import { useTranslation } from "react-i18next"
import { taxFigureIsRated, type TaxLineStatus } from "@avuny/contracts"

/** Printed where no tax figure is a rated result, so the page never shows a zero that reads as "tax came to nothing". */
export const NO_TAX_FIGURE = "—"

/**
 * The tax figure for a document or a line (#1041). A classified line prints its amount, including a legitimate
 * zero from a zero-rated or exempt code. An unconfigured or unrecorded line prints no figure at all.
 */
export function taxFigure(
  status: TaxLineStatus,
  amount: string,
  money: (value: string) => string
): string {
  return taxFigureIsRated(status) ? money(amount) : NO_TAX_FIGURE
}

/**
 * The sentence that goes with a document whose tax was not fully classified. Nothing prints for a resolved
 * document, because there is nothing to explain. The words are the receipt's words, so a customer reading both
 * documents reads the same sentence.
 */
export function InvoiceTaxStatusNote({ status }: { status: TaxLineStatus }) {
  const { t } = useTranslation("sales-invoice")
  if (status === "TAX_RESOLVED") return null
  return (
    <span className="text-xs text-muted-foreground">
      {status === "TAX_UNKNOWN" ? t("ui.taxStatusUnknown") : t("ui.taxNotConfigured")}
    </span>
  )
}
