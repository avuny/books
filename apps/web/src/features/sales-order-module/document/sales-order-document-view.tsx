import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { SalesOrderDto } from "@avuny/contracts"

import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import { formatQuantity } from "@/lib/format-quantity"
import { formatDateOnly } from "@/lib/format-date"
import {
  SALES_ORDER_DOCUMENT_ID,
  SALES_ORDER_DOCUMENT_PRINT_CSS,
  salesOrderDocumentLineLabel,
  salesOrderDocumentTotals,
} from "./sales-order-document"

/**
 * The printable sales order (#1936). Everything comes from the order the detail screen already holds,
 * so printing costs no request and cannot print a figure the screen does not show. It follows the page
 * direction, so Arabic prints right to left.
 */
export function SalesOrderDocumentView({
  order,
  organizationName,
}: {
  order: SalesOrderDto
  organizationName?: string | null
}) {
  const { t, i18n } = useTranslation("sales-order")
  const money = (value: string) => formatMinorAmount(value, order.currency, i18n.language)
  const generatedAt = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(new Date())

  return (
    <>
      <style>{SALES_ORDER_DOCUMENT_PRINT_CSS}</style>
      <div id={SALES_ORDER_DOCUMENT_ID} className="mx-auto w-full min-w-0 max-w-full space-y-4 bg-white p-4 text-sm text-black">
        {/* Stacked on a phone, two columns from `sm` up, so the header's shape never depends on the
            length of the organisation name. */}
        <header className="flex flex-col gap-2 border-b border-black pb-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="space-y-0.5">
            {organizationName ? <div className="text-base font-bold">{organizationName}</div> : null}
            <div className="text-xs text-black/70">{t("ui.print.seller")}</div>
          </div>
          <div className="space-y-0.5 text-start sm:text-end">
            <div className="text-base font-bold">{t("ui.print.documentTitle")}</div>
            {/* The digits stay LTR; the block still aligns to the document start, so the stacked phone
                header does not throw the number to the opposite edge from the title and status. */}
            <div className="text-xs"><span dir="ltr">{order.number}</span></div>
            <div className="text-xs">{t(`labels.status.${order.status}`)}</div>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          <DocumentField label={t("details.customer")} value={order.partyName} />
          <DocumentField label={t("details.orderDate")} value={formatDateOnly(order.orderDate, i18n.language)} />
          <DocumentField
            label={t("details.expectedDelivery")}
            value={order.requestedDeliveryDate ? formatDateOnly(order.requestedDeliveryDate, i18n.language) : null}
          />
          <DocumentField label={t("details.paymentTerm")} value={order.paymentTermName} />
          <DocumentField label={t("details.warehouse")} value={order.warehouseName} />
          <DocumentField label={t("details.customerReference")} value={order.customerReference} />
        </dl>

        {/* Fixed layout with declared widths, so a long item name or SKU wraps inside its own column
            instead of pushing the quantity and the amounts into each other at phone width. The number
            columns never wrap; the item column does, at any character. */}
        <table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-8" />
            <col />
            <col className="w-16" />
            <col className="w-[5.5rem]" />
            <col className="w-[5.5rem]" />
          </colgroup>
          <thead className="border-b border-black/40">
            <tr>
              <th className="py-1 pe-1 text-start font-semibold">{t("ui.print.lineNo")}</th>
              <th className="py-1 pe-1 text-start font-semibold">{t("lineFields.item")}</th>
              <th className="py-1 pe-1 text-start font-semibold">{t("lineFields.ordered")}</th>
              <th className="py-1 pe-1 text-start font-semibold">{t("lineFields.unitPrice")}</th>
              <th className="py-1 text-end font-semibold">{t("details.lineTotal")}</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line) => (
              <tr key={line.id} className="border-b border-black/10">
                <td className="py-1 pe-1 align-top tabular-nums">{line.lineNo}</td>
                <td className="py-1 pe-1 align-top [overflow-wrap:anywhere]">
                  {salesOrderDocumentLineLabel(line)}
                  {line.itemSku ? <span className="block text-black/60">{line.itemSku}</span> : null}
                </td>
                <td className="py-1 pe-1 align-top whitespace-nowrap tabular-nums">
                  {formatQuantity(line.orderedQty)} {line.unitSymbol ?? ""}
                </td>
                <td className="py-1 pe-1 align-top whitespace-nowrap tabular-nums">{money(line.unitPrice)}</td>
                <td className="py-1 align-top whitespace-nowrap text-end tabular-nums">{money(line.lineTotalAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <dl className="w-full max-w-xs space-y-1 text-xs">
            {salesOrderDocumentTotals(order).map((row) => (
              <div
                key={row.label}
                className={
                  row.label === "total" || row.label === "netDue"
                    ? "flex justify-between gap-3 border-t border-black pt-1 font-semibold"
                    : "flex justify-between gap-3"
                }
              >
                <dt>{t(`ui.print.${row.label}`)}</dt>
                <dd className="whitespace-nowrap text-end">{money(row.amount)}</dd>
              </div>
            ))}
          </dl>
        </div>

        {order.notes ? (
          <section className="space-y-1 border-t border-black/20 pt-2 text-xs">
            <div className="font-semibold">{t("ui.print.notes")}</div>
            <p className="whitespace-pre-line">{order.notes}</p>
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
