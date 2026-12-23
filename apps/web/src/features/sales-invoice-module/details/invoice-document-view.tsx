import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { documentTaxStatus } from "@avuny/contracts"
import type { SalesInvoiceDto } from "@avuny/contracts"

import { TaxStatusNote, taxFigure } from "@/features/lib/tax-status"
import { formatQuantity } from "@/lib/format-quantity"
import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import {
  INVOICE_DOCUMENT_ID,
  INVOICE_DOCUMENT_PRINT_CSS,
  invoiceDocumentLineLabel,
  invoiceDocumentTotals,
} from "./invoice-document"

/**
 * The printable invoice (#1617). Everything it shows comes from the DTO the detail screen has already
 * loaded plus the organisation's own name, so printing costs no request and cannot print a figure the
 * screen does not show. Tax goes through `taxFigure`, so a document whose tax was never classified
 * prints no figure rather than a zero that reads as "tax came to nothing" (#1041). It follows the page
 * direction, so Arabic prints right to left.
 */
export function InvoiceDocumentView({
  invoice,
  organizationName,
}: {
  invoice: SalesInvoiceDto
  organizationName?: string | null
}) {
  const { t, i18n } = useTranslation("sales-invoice")
  const money = (value: string) =>
    formatMinorAmount(value, invoice.currency, i18n.language)
  const taxStatus = documentTaxStatus(invoice.lines)
  const generatedAt = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date())

  return (
    <>
      <style>{INVOICE_DOCUMENT_PRINT_CSS}</style>
      <div
        id={INVOICE_DOCUMENT_ID}
        className="mx-auto w-full max-w-full min-w-0 space-y-4 bg-white p-4 text-sm text-black"
      >
        {/* Same header shape as the credit note, and the same defect at 390px: a `justify-between` row
            that only wraps when the blocks do not fit makes the layout depend on the organisation's name.
            Stacked on a phone, two columns from `sm` up. */}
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
              <span dir="ltr">{invoice.number}</span>
            </div>
            <div className="text-xs">
              {t(`labels.status.${invoice.status}`)}
            </div>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          <DocumentField
            label={t("ui.customer")}
            value={invoice.customerName}
          />
          <DocumentField
            label={t("ui.order")}
            value={invoice.salesOrderNumber}
          />
          <DocumentField
            label={t("ui.invoiceDate")}
            value={invoice.invoiceDate}
          />
          <DocumentField label={t("ui.dueDate")} value={invoice.dueDate} />
          <DocumentField
            label={t("ui.paymentTerm")}
            value={invoice.paymentTermName}
          />
        </dl>

        {/* A4 is wide enough for seven columns, a 390px phone is not: the table keeps a minimum
            width and scrolls inside the dialog rather than crushing its columns into each other
            (the mobile capture on #1913 showed the item name running into the unit symbol).
            `min-w-0` is load-bearing: without it the table's min-content width stretches every
            ancestor, the dialog grows past the viewport, and the totals block gets clipped too. */}
        <div className="w-full min-w-0 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-black">
                <th className="w-8 py-1 text-start font-semibold">
                  {t("ui.print.lineNo")}
                </th>
                <th className="py-1 text-start font-semibold">
                  {t("ui.item")}
                </th>
                <th className="w-20 py-1 text-center font-semibold">
                  {t("ui.qty")}
                </th>
                <th className="w-24 py-1 text-end font-semibold">
                  {t("ui.unitPrice")}
                </th>
                <th className="w-24 py-1 text-end font-semibold">
                  {t("ui.net")}
                </th>
                <th className="w-24 py-1 text-end font-semibold">
                  {t("ui.tax")}
                </th>
                <th className="w-24 py-1 text-end font-semibold">
                  {t("ui.lineTotal")}
                </th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((line) => (
                <tr
                  key={line.id}
                  className="border-b border-black/20 align-top"
                >
                  <td className="py-1 text-start">{line.lineNo}</td>
                  <td className="py-1">
                    <div>{invoiceDocumentLineLabel(line)}</div>
                    {line.itemName && line.description ? (
                      <div className="text-[11px] text-black/70">
                        {line.description}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-1 text-center whitespace-nowrap">
                    {formatQuantity(line.quantity)} {line.unitSymbol ?? ""}
                  </td>
                  <td className="py-1 text-end whitespace-nowrap">
                    {money(line.unitPrice)}
                  </td>
                  <td className="py-1 text-end whitespace-nowrap">
                    {money(line.netAmount)}
                  </td>
                  <td className="py-1 text-end whitespace-nowrap">
                    {taxFigure(line.documentTaxStatus, line.taxAmount, money)}
                  </td>
                  <td className="py-1 text-end font-semibold whitespace-nowrap">
                    {money(line.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <dl className="w-full max-w-xs space-y-1 text-xs">
            {invoiceDocumentTotals(invoice).map((row) => (
              <div
                key={row.label}
                className={
                  row.label === "total" || row.label === "outstanding"
                    ? "flex justify-between gap-3 border-t border-black pt-1 font-semibold"
                    : "flex justify-between gap-3"
                }
              >
                <dt>{t(`ui.${row.label}`)}</dt>
                <dd className="text-end">
                  {row.label === "tax"
                    ? taxFigure(taxStatus, row.amount, money)
                    : money(row.amount)}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <TaxStatusNote
          status={taxStatus}
          copy={{
            notConfigured: t("ui.taxNotConfigured"),
            unknown: t("ui.taxStatusUnknown"),
          }}
        />

        {invoice.notes ? (
          <section className="space-y-1 border-t border-black/20 pt-2 text-xs">
            <div className="font-semibold">{t("ui.notes")}</div>
            <p className="whitespace-pre-line">{invoice.notes}</p>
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
