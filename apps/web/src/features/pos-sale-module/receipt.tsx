import { useTranslation } from "react-i18next"
import type { PosSaleReceipt } from "@avuny/contracts"

import { currencyDigits } from "../sales-order-module/lib"
import { formatMinor } from "./cart"

/**
 * Printable receipt. Printing shows only this block, on a narrow thermal roll (80 mm) when the printer is one, and
 * as plain text on A4 otherwise. It follows the page direction, so Arabic prints right to left.
 */
export const RECEIPT_ID = "pos-receipt"

const PRINT_CSS = `
@page { size: 80mm auto; margin: 3mm; }
@media print {
  body * { visibility: hidden !important; }
  #${RECEIPT_ID}, #${RECEIPT_ID} * { visibility: visible !important; }
  #${RECEIPT_ID} { position: absolute; inset-inline-start: 0; top: 0; width: 74mm; max-width: 74mm; margin: 0; padding: 0; color: #000; background: #fff; box-shadow: none; border: 0; }
}
`

export function ReceiptView({ receipt }: { receipt: PosSaleReceipt }) {
  const { t, i18n } = useTranslation("pos-sale")
  const digits = currencyDigits(receipt.currency)
  const money = (v: string) => formatMinor(v, digits, i18n.language)
  const when = new Date(receipt.createdAt)
  const dateText = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(when)

  return (
    <>
      <style>{PRINT_CSS}</style>
      <div
        id={RECEIPT_ID}
        className="mx-auto w-full max-w-[74mm] space-y-2 bg-white p-3 text-[12px] leading-5 text-black"
      >
        <div className="text-center">
          <div className="text-sm font-bold">{receipt.organizationName}</div>
          <div>{t("ui.receipt.title")}</div>
        </div>
        <div className="space-y-0.5 border-y border-dashed border-black py-1">
          <div className="flex justify-between gap-2">
            <span>{t("ui.receipt.number")}</span>
            <span dir="ltr">{receipt.invoiceNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>{t("ui.receipt.date")}</span>
            <span>{dateText}</span>
          </div>
          {receipt.customerName && !receipt.isWalkIn ? (
            <div className="flex justify-between gap-2">
              <span>{t("ui.receipt.customer")}</span>
              <span>{receipt.customerName}</span>
            </div>
          ) : null}
        </div>
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="border-b border-black text-start">
              <th className="w-[46%] py-0.5 text-start font-semibold">
                {t("ui.receipt.item")}
              </th>
              <th className="w-[14%] py-0.5 text-center font-semibold">
                {t("ui.receipt.qty")}
              </th>
              <th className="w-[40%] py-0.5 text-end font-semibold">
                {t("ui.receipt.amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {receipt.lines.map((l, i) => (
              <tr key={i} className="align-top">
                <td className="py-0.5 pe-1 break-words">
                  {l.itemName ?? ""}
                  {/* #1502: price then unit. Without an explicit direction this line inherits the paragraph's, and an
                      Arabic receipt prints the unit first, so the number under the item name reads as another price. */}
                  <div className="text-[10px] opacity-80" dir="ltr">
                    {money(l.unitPrice)}
                    {l.unitSymbol ? ` / ${l.unitSymbol}` : ""}
                  </div>
                </td>
                <td className="py-0.5 text-center" dir="ltr">
                  {l.quantity.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")}
                </td>
                <td className="py-0.5 text-end" dir="ltr">
                  {money(l.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="space-y-0.5 border-t border-dashed border-black pt-1">
          {BigInt(receipt.discountAmount) > 0n ? (
            <div className="flex justify-between">
              <span>{t("ui.receipt.discount")}</span>
              <span dir="ltr">-{money(receipt.discountAmount)}</span>
            </div>
          ) : null}
          {BigInt(receipt.taxAmount) > 0n ? (
            <div className="flex justify-between">
              <span>{t("ui.receipt.tax")}</span>
              <span dir="ltr">{money(receipt.taxAmount)}</span>
            </div>
          ) : null}
          {receipt.taxStatus === "TAX_UNKNOWN" ? (
            // #1041: a sale written before the status existed, whose stored evidence cannot say whether a
            // classification happened. It says so rather than printing a zero that reads as a rated sale.
            <div className="flex justify-between">
              <span>{t("ui.receipt.taxStatusUnknown")}</span>
            </div>
          ) : null}
          {receipt.taxStatus === "TAX_NOT_CONFIGURED" ? (
            // #1041: a sale with no tax configuration says so, so the receipt never reads as a sale where tax
            // was calculated and came to nothing.
            <div className="flex justify-between">
              <span>{t("ui.receipt.taxNotConfigured")}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-sm font-bold">
            <span>{t("ui.receipt.total")}</span>
            <span dir="ltr">
              {money(receipt.total)} {receipt.currency}
            </span>
          </div>
          <div className="flex justify-between">
            <span>{t("ui.receipt.paidBy")}</span>
            <span>
              {receipt.paymentMethod === "CASH" ? t("ui.cash") : t("ui.card")}
            </span>
          </div>
        </div>
        <div className="pt-1 text-center">{t("ui.receipt.thanks")}</div>
      </div>
    </>
  )
}
