import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"

import { currencyDigits } from "../sales-order-module/lib"
import { formatMinor } from "./cart"
import { useSalesOrderAbilities } from "../sales-order-module/sales-order-api"
import { useAdvancePosSaleMutation, usePosSales } from "./pos-sale-api"
import { ReceiptDialog } from "./receipt-dialog"

type Props = { orgId: string; onNewSale: () => void }

export function SaleHistory({ orgId, onNewSale }: Props) {
  const { t, i18n } = useTranslation("pos-sale")
  const { items, isLoading, error } = usePosSales(orgId)
  const advance = useAdvancePosSaleMutation(orgId)
  // The advance route requires create:sales-order, so a cashier without it is not offered an action that
  // would only come back 403 (#1589 review).
  const abilities = useSalesOrderAbilities(orgId)
  const canFinish = abilities.canCreate
  const [receiptId, setReceiptId] = useState<string | null>(null)
  const [finishing, setFinishing] = useState<string | null>(null)
  const [finishError, setFinishError] = useState<string | null>(null)

  /**
   * Finish a sale that was left PROCESSING (#1589).
   *
   * A sale posts one document per request, so a tab closed mid-sale leaves it with some documents posted and
   * the rest missing. The idempotency key lived in that tab, but the steps do not need it: each step's
   * document id is derived from the sale and the step, so finishing from here resumes exactly what is
   * missing and cannot post a document twice. Five answers is the cap - four steps plus the one that reports
   * COMPLETED - so a server that kept answering PROCESSING fails here instead of hammering the API.
   */
  const finish = async (saleId: string) => {
    setFinishError(null)
    setFinishing(saleId)
    try {
      let sale = (await advance.mutateAsync({ orgId, saleId })) as { data?: { status?: string } }
      for (let step = 0; step < 5 && sale?.data?.status === "PROCESSING"; step++) {
        sale = (await advance.mutateAsync({ orgId, saleId })) as { data?: { status?: string } }
      }
      if (sale?.data?.status === "PROCESSING") setFinishError(t("ui.history.finishFailed"))
    } catch {
      setFinishError(t("ui.history.finishFailed"))
    } finally {
      setFinishing(null)
    }
  }
  const fmt = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" })

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("ui.historyTitle")}</h1>
        <Button onClick={onNewSale}>{t("ui.newSale")}</Button>
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">{t("ui.history.loading")}</p> : null}
      {error ? <p className="text-sm text-destructive">{t("ui.history.error")}</p> : null}
      {finishError ? <p className="text-sm text-destructive">{finishError}</p> : null}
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
                    ) : s.status === "PROCESSING" && canFinish ? (
                      <Button variant="outline" size="sm" disabled={finishing === s.id} onClick={() => finish(s.id)}>
                        {finishing === s.id ? t("ui.history.finishing") : t("ui.history.finish")}
                      </Button>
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
