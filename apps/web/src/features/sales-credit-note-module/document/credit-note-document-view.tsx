import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { SalesCreditNoteDto } from "@avuny/contracts"

import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import {
  CREDIT_NOTE_DOCUMENT_ID,
  CREDIT_NOTE_DOCUMENT_PRINT_CSS,
  creditNoteDocumentTotals,
} from "./credit-note-document"

/**
 * The printable credit note (#1936). Everything comes from the note the list already holds, so
 * printing costs no request and cannot print a figure the screen does not show. It follows the page
 * direction, so Arabic prints right to left.
 */
export function CreditNoteDocumentView({
  note,
  organizationName,
}: {
  note: SalesCreditNoteDto
  organizationName?: string | null
}) {
  const { t, i18n } = useTranslation("sales-credit-note")
  const money = (value: string) =>
    formatMinorAmount(value, note.currency, i18n.language)
  const generatedAt = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date())

  return (
    <>
      <style>{CREDIT_NOTE_DOCUMENT_PRINT_CSS}</style>
      <div
        id={CREDIT_NOTE_DOCUMENT_ID}
        className="mx-auto w-full max-w-full min-w-0 space-y-4 bg-white p-4 text-sm text-black"
      >
        {/* Stacked on a phone, two columns from `sm` up. A `justify-between` row alone only wraps when
            the two blocks happen not to fit, so a short organisation name put the seller and the title
            on one line and a long one split them: the header's shape depended on the data. At 390px the
            document now always reads organisation first, then the title beneath it. */}
        <header className="flex flex-col gap-2 border-b border-black pb-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="space-y-0.5">
            {organizationName ? (
              <div className="text-base font-bold">{organizationName}</div>
            ) : null}
            <div className="text-xs text-black/70">{t("ui.print.seller")}</div>
          </div>
          <div className="space-y-0.5 text-start sm:text-end">
            <div className="text-base font-bold">
              {t("ui.print.documentTitle")}
            </div>
            {/* The digits stay LTR; the block still aligns to the document start, so the stacked phone header
                does not throw the number to the opposite edge from the title and status. */}
            <div className="text-xs">
              <span dir="ltr">{note.number}</span>
            </div>
            <div className="text-xs">{t(`labels.status.${note.status}`)}</div>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          <DocumentField label={t("ui.customer")} value={note.customerName} />
          <DocumentField label={t("ui.date")} value={note.creditDate} />
          <DocumentField
            label={t("ui.invoice")}
            value={note.salesInvoiceNumber ?? note.salesInvoiceId}
          />
          <DocumentField label={t("ui.reason")} value={note.reason} />
        </dl>

        <div className="flex justify-end">
          <dl className="w-full max-w-xs space-y-1 text-xs">
            {creditNoteDocumentTotals(note).map((row) => (
              <div
                key={row.label}
                className={
                  row.label === "total"
                    ? "flex justify-between gap-3 border-t border-black pt-1 font-semibold"
                    : "flex justify-between gap-3"
                }
              >
                <dt>{t(`ui.print.${row.label}`)}</dt>
                <dd className="text-end whitespace-nowrap">
                  {money(row.amount)}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {note.notes ? (
          <section className="space-y-1 border-t border-black/20 pt-2 text-xs">
            <div className="font-semibold">{t("ui.print.notes")}</div>
            <p className="whitespace-pre-line">{note.notes}</p>
          </section>
        ) : null}

        <footer className="border-t border-black/20 pt-2 text-[11px] text-black/70">
          {t("ui.print.generatedAt", { date: generatedAt })}
        </footer>
      </div>
    </>
  )
}

function DocumentField({ label, value }: { label: string; value: ReactNode }) {
  if (!value) return null
  return (
    <div className="flex flex-col">
      <dt className="text-[11px] text-black/60">{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
