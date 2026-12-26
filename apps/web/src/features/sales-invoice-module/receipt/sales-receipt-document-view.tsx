import { useTranslation } from "react-i18next"
import { documentTaxStatus } from "@avuny/contracts"
import type { CustomerPaymentDto, SalesInvoiceDto } from "@avuny/contracts"

import { TaxStatusNote, taxFigure } from "@/features/lib/tax-status"
import { formatQuantity } from "@/lib/format-quantity"
import { formatDateOnly } from "@/lib/format-date"
import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import { invoiceDocumentLineLabel } from "../details/invoice-document"
import {
  SALES_RECEIPT_DOCUMENT_ID,
  SALES_RECEIPT_DOCUMENT_PRINT_CSS,
  receiptAllocationAmount,
  receiptMethodKey,
  receiptOutstandingAfter,
  receiptSettlesInvoice,
} from "./sales-receipt-document"

/**
 * The printable sales receipt (#1936). A receipt is a payment document, not a second copy of the
 * invoice: it names the invoice it settles, the amount of this payment that went against it, and what
 * the invoice still owes afterwards. Every figure comes from the invoice and payment the caller already
 * holds, so printing costs no request and cannot print a number the screen does not show.
 *
 * Tax goes through `taxFigure`, so an invoice whose tax was never classified prints no figure rather
 * than a zero that reads as "tax came to nothing" (#1041). It follows the page direction, so Arabic
 * prints right to left; amounts and numbers stay `dir="ltr"` so a mixed line never reverses.
 */
export function SalesReceiptDocumentView({
  invoice,
  payment,
  organizationName,
}: {
  invoice: SalesInvoiceDto
  payment: CustomerPaymentDto
  organizationName?: string | null
}) {
  const { t, i18n } = useTranslation("sales-invoice")
  const money = (value: string) =>
    formatMinorAmount(value, invoice.currency, i18n.language)
  const taxStatus = documentTaxStatus(invoice.lines)
  const allocation = receiptAllocationAmount({ invoice, payment })
  const outstanding = receiptOutstandingAfter({ invoice, payment })
  const settled = receiptSettlesInvoice({ invoice, payment })
  const generatedAt = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date())

  return (
    <>
      <style>{SALES_RECEIPT_DOCUMENT_PRINT_CSS}</style>
      <div
        id={SALES_RECEIPT_DOCUMENT_ID}
        className="mx-auto w-full max-w-full min-w-0 space-y-4 bg-white p-4 text-sm text-black"
      >
        <header className="flex flex-col gap-2 border-b border-black pb-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="space-y-0.5">
            {organizationName ? (
              <div className="text-base font-bold">{organizationName}</div>
            ) : null}
            <div className="text-xs text-black/70">{t("ui.print.seller")}</div>
          </div>
          <div className="space-y-0.5 text-start sm:text-end">
            <div className="text-base font-bold">
              {t("ui.receiptDocument.title")}
            </div>
            <div className="text-xs">
              <span dir="ltr">{payment.number}</span>
            </div>
            <div className="text-xs">
              {formatDateOnly(payment.paymentDate, i18n.language)}
            </div>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          <DocumentField
            label={t("ui.customer")}
            value={invoice.customerName}
          />
          <DocumentField
            label={t("ui.receiptDocument.invoice")}
            value={invoice.number ?? ""}
            ltr
          />
          <DocumentField
            label={t("ui.invoiceDate")}
            value={formatDateOnly(invoice.invoiceDate, i18n.language)}
          />
          <DocumentField
            label={t("ui.receiptDocument.method")}
            value={t(receiptMethodKey(payment.method))}
          />
          <DocumentField
            label={t("ui.receiptDocument.reference")}
            value={payment.referenceNumber}
          />
        </dl>

        {/* The same table shape the invoice document uses: A4 is wide enough for three columns, a 390px
            phone is not, so the table keeps a minimum width and scrolls inside the dialog rather than
            crushing the item name into the quantity. */}
        <div className="w-full min-w-0 overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-black">
                <th className="py-1 text-start font-semibold">
                  {t("ui.item")}
                </th>
                <th className="w-24 py-1 text-center font-semibold">
                  {t("ui.qty")}
                </th>
                <th className="w-28 py-1 text-end font-semibold">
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
                  <td className="py-1">
                    <div>{invoiceDocumentLineLabel(line)}</div>
                    {line.itemName && line.description ? (
                      <div className="text-[11px] text-black/70">
                        {line.description}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-1 text-center whitespace-nowrap" dir="ltr">
                    {formatQuantity(line.quantity)} {line.unitSymbol ?? ""}
                  </td>
                  <td className="py-1 text-end whitespace-nowrap" dir="ltr">
                    {money(line.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <dl className="w-full max-w-xs space-y-1 text-xs">
            <div className="flex justify-between gap-3">
              <dt>{t("ui.tax")}</dt>
              <dd className="text-end" dir="ltr">
                {taxFigure(taxStatus, invoice.taxAmount, money)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>{t("ui.total")}</dt>
              <dd className="text-end" dir="ltr">
                {money(invoice.total)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>{t("ui.receiptDocument.paid")}</dt>
              <dd className="text-end" dir="ltr">
                {allocation === null ? "—" : money(allocation)}
              </dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-black pt-1 font-semibold">
              <dt>{t("ui.outstanding")}</dt>
              <dd className="text-end" dir="ltr">
                {money(outstanding)}
              </dd>
            </div>
          </dl>
        </div>

        {settled ? (
          <p className="text-xs font-semibold">
            {t("ui.receiptDocument.settled")}
          </p>
        ) : null}
        {allocation === null ? (
          <p className="text-xs text-black/70">
            {t("ui.receiptDocument.notAllocated")}
          </p>
        ) : null}
        <TaxStatusNote
          status={taxStatus}
          copy={{
            notConfigured: t("ui.taxNotConfigured"),
            unknown: t("ui.receiptDocument.taxUnknown"),
          }}
        />

        <footer className="border-t border-black/20 pt-2 text-[11px] text-black/70">
          {t("ui.print.generatedAt", { date: generatedAt })}
        </footer>
      </div>
    </>
  )
}

function DocumentField({
  label,
  value,
  ltr,
}: {
  label: string
  value: string | null | undefined
  ltr?: boolean
}) {
  return (
    <div className="flex flex-col">
      <dt className="text-[11px] text-black/60">{label}</dt>
      <dd className={ltr ? "" : undefined} dir={ltr ? "ltr" : undefined}>
        {value ?? "—"}
      </dd>
    </div>
  )
}
