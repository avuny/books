import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"

import { currencyDigits } from "../sales-order-module/lib"
import { formatMinor } from "./cart"
import { usePosSales } from "./pos-sale-api"
import { ReceiptDialog } from "./receipt-dialog"

type Props = { orgId: string; onNewSale: () => void }

export function SaleHistory({ orgId, onNewSale }: Props) {
  const { t, i18n } = useTranslation("pos-sale")
  const { items, isLoading, error } = usePosSales(orgId)
  const [receiptId, setReceiptId] = useState<string | null>(null)
  const fmt = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" })

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("ui.historyTitle")}</h1>
        <Button onClick={onNewSale}>{t("ui.newSale")}</Button>
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">{t("ui.history.loading")}</p> : null}
      {error ? <p className="text-sm text-destructive">{t("ui.history.error")}</p> : null}
      {!isLoading && !error && items.length === 0 ? <p className="text-sm text-muted-foreground">{t("ui.history.empty")}</p> : null}
      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-start">
              <tr>
                <th className="p-2 text-start font-medium">{t("ui.history.date")}</th>
                <th className="p-2 text-start font-medium">{t("ui.history.number")}</th>
                <th className="p-2 text-start font-medium">{t("ui.history.customer")}</th>
                <th className="p-2 text-end font-medium">{t("ui.history.total")}</th>
                <th className="p-2 text-start font-medium">{t("ui.history.status")}</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-2">{fmt.format(new Date(s.createdAt))}</td>
                  <td className="p-2" dir="ltr">{s.invoiceNumber ?? "-"}</td>
                  <td className="p-2">{s.isWalkIn ? t("ui.walkIn") : (s.customerName ?? "-")}</td>
                  <td className="p-2 text-end" dir="ltr">
                    {s.total && s.currency ? `${formatMinor(s.total, currencyDigits(s.currency), i18n.language)} ${s.currency}` : "-"}
                  </td>
                  <td className="p-2"><Badge variant={s.status === "COMPLETED" ? "secondary" : "outline"}>{t(`ui.status.${s.status}`)}</Badge></td>
                  <td className="p-2 text-end">
                    {s.status === "COMPLETED" ? (
                      <Button variant="outline" size="sm" onClick={() => setReceiptId(s.id)}>{t("ui.history.reprint")}</Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <ReceiptDialog orgId={orgId} saleId={receiptId} onClose={() => setReceiptId(null)} />
    </div>
  )
}
