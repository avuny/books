import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { useBillingReceipt } from "./billing-api"

/** Money digits stay Latin (the app's convention); grouping and fraction digits follow the interface. */
const money = (minor: number, currency: string, language: string) =>
  `${(minor / 100).toLocaleString(`${language.split("-")[0]}-u-nu-latn`, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`
const day = (iso: string | null, language: string) =>
  iso ? new Date(iso).toLocaleDateString(language) : ""

/** Printable receipt for a paid invoice. Seller details come from the admin app and may be empty. */
export function ReceiptDialog({
  orgId,
  invoiceId,
}: {
  orgId: string
  invoiceId: string
}) {
  const { t, i18n } = useTranslation("organization")
  const language = i18n.resolvedLanguage ?? i18n.language
  const [open, setOpen] = useState(false)
  const { receipt, isLoading, isError } = useBillingReceipt(
    orgId,
    invoiceId,
    open
  )
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {t("billing.receiptView.viewReceipt")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("billing.receiptView.receipt")}</DialogTitle>
          </DialogHeader>
          {isLoading && <Skeleton className="h-40 w-full" />}
          {isError && (
            <p className="text-sm text-destructive">
              {t("billing.receiptView.loadError")}
            </p>
          )}
          {receipt && (
            <div id="receipt-print" className="space-y-4 text-sm">
              <div className="flex flex-wrap justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">
                    {t("billing.receiptView.seller")}
                  </div>
                  {receipt.seller.legalName && (
                    <div className="font-medium">
                      {receipt.seller.legalName}
                    </div>
                  )}
                  {receipt.seller.address && (
                    <div className="whitespace-pre-line">
                      {receipt.seller.address}
                    </div>
                  )}
                  {receipt.seller.taxNumber && (
                    <div>
                      {t("billing.receiptView.taxNumber")}:{" "}
                      {receipt.seller.taxNumber}
                    </div>
                  )}
                  {receipt.seller.email && <div>{receipt.seller.email}</div>}
                  {receipt.seller.phone && <div>{receipt.seller.phone}</div>}
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">
                    {t("billing.receiptView.buyer")}
                  </div>
                  <div className="font-medium">{receipt.buyer.name}</div>
                  <div>{receipt.number}</div>
                  <div>
                    {t("billing.receiptView.paidOn")}:{" "}
                    {day(receipt.paidAt, language)}
                  </div>
                  {receipt.paymentMethod && (
                    <div>
                      {t("billing.receiptView.method")}: {receipt.paymentMethod}
                    </div>
                  )}
                  {receipt.paymentReference && (
                    <div>
                      {t("billing.receiptView.reference")}:{" "}
                      {receipt.paymentReference}
                    </div>
                  )}
                </div>
              </div>
              <table className="w-full">
                <thead>
                  <tr className="border-b text-start text-xs text-muted-foreground">
                    <th className="py-1 text-start">
                      {t("billing.receiptView.description")}
                    </th>
                    <th className="py-1 text-end">
                      {t("billing.receiptView.qty")}
                    </th>
                    <th className="py-1 text-end">
                      {t("billing.receiptView.lineTotal")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {receipt.lines.map((l, i) => (
                    <tr key={i} className="border-b">
                      <td className="py-1">{l.description}</td>
                      <td className="py-1 text-end">{l.quantity}</td>
                      <td className="py-1 text-end">
                        {money(l.amountMinor, receipt.currency, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="ms-auto w-56 space-y-0.5">
                <div className="flex justify-between">
                  <span>{t("billing.receiptView.subtotal")}</span>
                  <span>
                    {money(receipt.subtotalMinor, receipt.currency, language)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{t("billing.receiptView.tax")}</span>
                  <span>
                    {money(receipt.taxMinor, receipt.currency, language)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>{t("billing.receiptView.total")}</span>
                  <span>
                    {money(receipt.totalMinor, receipt.currency, language)}
                  </span>
                </div>
              </div>
              {receipt.seller.footerNote && (
                <p className="text-xs text-muted-foreground">
                  {receipt.seller.footerNote}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            {receipt && (
              <Button variant="outline" onClick={() => window.print()}>
                {t("billing.receiptView.print")}
              </Button>
            )}
            <Button onClick={() => setOpen(false)}>
              {t("billing.receiptView.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
