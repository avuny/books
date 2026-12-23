import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { currencyDigits } from "../sales-order-module/lib"
import { formatMinor } from "./cart"
import { useSalesOrderAbilities } from "../sales-order-module/sales-order-api"
import {
  useAdvancePosSaleMutation,
  useCancelPosSaleMutation,
  usePosSales,
} from "./pos-sale-api"
import { useIsMobile } from "../../hooks/use-mobile"
import { ReceiptDialog } from "./receipt-dialog"

/**
 * The register may cancel a sale whose documents can still be reversed (#1613, #1677). This mirrors
 * `cancelDecision` on the server: a COMPLETED sale is reversed through its own invoice and payment, and a
 * COMPENSATED one is already reversed and carries the reason, so neither is offered here. A CANCELLED sale has
 * nothing left to do. PROCESSING and FAILED are both cancellable, and the server is the one that decides.
 */
function canCancel(status: string): boolean {
  return (
    status !== "COMPLETED" && status !== "COMPENSATED" && status !== "CANCELLED"
  )
}

type Props = { orgId: string; onNewSale: () => void }

export function SaleHistory({ orgId, onNewSale }: Props) {
  const { t, i18n } = useTranslation("pos-sale")
  const { items, isLoading, error } = usePosSales(orgId)
  const advance = useAdvancePosSaleMutation(orgId)
  const cancelSale = useCancelPosSaleMutation(orgId)
  // Both actions go through routes that require create:sales-order, so a cashier without it is not offered an
  // action that would only come back 403 (#1589 review).
  const abilities = useSalesOrderAbilities(orgId)
  const canFinish = abilities.canCreate
  const [receiptId, setReceiptId] = useState<string | null>(null)
  const [finishing, setFinishing] = useState<string | null>(null)
  const [finishError, setFinishError] = useState<string | null>(null)
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)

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
      let sale = (await advance.mutateAsync({ orgId, posSaleId: saleId })) as {
        data?: { status?: string }
      }
      for (
        let step = 0;
        step < 5 && sale?.data?.status === "PROCESSING";
        step++
      ) {
        sale = (await advance.mutateAsync({ orgId, posSaleId: saleId })) as {
          data?: { status?: string }
        }
      }
      if (sale?.data?.status === "PROCESSING")
        setFinishError(t("ui.history.finishFailed"))
    } catch {
      setFinishError(t("ui.history.finishFailed"))
    } finally {
      setFinishing(null)
    }
  }
  const cancel = async (saleId: string) => {
    setCancelError(null)
    setCancelling(saleId)
    try {
      await cancelSale.mutateAsync({ orgId, posSaleId: saleId })
      setConfirmCancel(null)
    } catch {
      // The route refuses a sale a step is posting on (409) and one whose reversal failed (422). Either way
      // nothing was reversed, so the row stays as it was and the cashier can press again.
      setCancelError(t("ui.history.cancelFailed"))
    } finally {
      setCancelling(null)
    }
  }
  const fmt = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  })
  // A phone cannot show six columns and a pair of buttons. Below the breakpoint the history is a list of cards,
  // which is what keeps the row's actions - and the status beside them - on screen (#1677).
  const isMobile = useIsMobile()
  const total = (s: (typeof items)[number]) =>
    s.total && s.currency
      ? `${formatMinor(s.total, currencyDigits(s.currency), i18n.language)} ${s.currency}`
      : "-"
  // A cancelled sale's documents were reversed, so its total is history rather than a live figure: muted and
  // struck, in both the card and the table (#1625 ruling). FAILED keeps its live total - that sale can still be
  // retried or cancelled, which is the different next move the two labels have to keep apart.
  const totalClass = (s: (typeof items)[number]) =>
    s.status === "CANCELLED" ? "text-muted-foreground line-through" : undefined
  const customer = (s: (typeof items)[number]) =>
    s.isWalkIn ? t("ui.walkIn") : (s.customerName ?? "-")
  const actions = (s: (typeof items)[number]) => (
    <div className="flex flex-wrap justify-end gap-2">
      {s.status === "COMPLETED" ? (
        <Button variant="outline" size="sm" onClick={() => setReceiptId(s.id)}>
          {t("ui.history.reprint")}
        </Button>
      ) : null}
      {s.status === "PROCESSING" && canFinish ? (
        <Button
          variant="outline"
          size="sm"
          disabled={finishing === s.id}
          onClick={() => finish(s.id)}
        >
          {finishing === s.id
            ? t("ui.history.finishing")
            : t("ui.history.finish")}
        </Button>
      ) : null}
      {canCancel(s.status) && canFinish ? (
        <Button
          variant="outline"
          size="sm"
          disabled={cancelling === s.id}
          onClick={() => setConfirmCancel(s.id)}
        >
          {cancelling === s.id
            ? t("ui.history.cancelling")
            : t("ui.history.cancel")}
        </Button>
      ) : null}
    </div>
  )
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("ui.historyTitle")}</h1>
        <Button onClick={onNewSale}>{t("ui.newSale")}</Button>
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">
          {t("ui.history.loading")}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-destructive">{t("ui.history.error")}</p>
      ) : null}
      {finishError ? (
        <p className="text-sm text-destructive">{finishError}</p>
      ) : null}
      {!isLoading && !error && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("ui.history.empty")}</p>
      ) : null}
      {items.length > 0 && isMobile ? (
        <ul className="flex flex-col gap-2">
          {items.map((s) => (
            <li key={s.id} className="rounded-md border p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium">
                  {fmt.format(new Date(s.createdAt))}
                </span>
                <Badge
                  variant={s.status === "COMPLETED" ? "secondary" : "outline"}
                  className={
                    s.status === "CANCELLED"
                      ? "h-auto min-w-0 shrink text-center whitespace-normal"
                      : undefined
                  }
                >
                  {t(`ui.status.${s.status}`)}
                </Badge>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                <dt className="text-muted-foreground">
                  {t("ui.history.number")}
                </dt>
                <dd dir="ltr">{s.invoiceNumber ?? "-"}</dd>
                <dt className="text-muted-foreground">
                  {t("ui.history.customer")}
                </dt>
                <dd>{customer(s)}</dd>
                <dt className="text-muted-foreground">
                  {t("ui.history.total")}
                </dt>
                <dd dir="ltr" className={totalClass(s)}>
                  {total(s)}
                </dd>
              </dl>
              <div className="mt-3">{actions(s)}</div>
            </li>
          ))}
        </ul>
      ) : null}
      {items.length > 0 && !isMobile ? (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-start">
              <tr>
                <th className="p-2 text-start font-medium">
                  {t("ui.history.date")}
                </th>
                <th className="p-2 text-start font-medium">
                  {t("ui.history.number")}
                </th>
                <th className="p-2 text-start font-medium">
                  {t("ui.history.customer")}
                </th>
                <th className="p-2 text-end font-medium">
                  {t("ui.history.total")}
                </th>
                <th className="p-2 text-start font-medium">
                  {t("ui.history.status")}
                </th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-2">{fmt.format(new Date(s.createdAt))}</td>
                  <td className="p-2" dir="ltr">
                    {s.invoiceNumber ?? "-"}
                  </td>
                  <td className="p-2">{customer(s)}</td>
                  <td
                    className={`p-2 text-end ${totalClass(s) ?? ""}`}
                    dir="ltr"
                  >
                    {total(s)}
                  </td>
                  <td className="p-2">
                    <Badge
                      variant={
                        s.status === "COMPLETED" ? "secondary" : "outline"
                      }
                      className={
                        s.status === "CANCELLED"
                          ? "h-auto min-w-0 shrink text-center whitespace-normal"
                          : undefined
                      }
                    >
                      {t(`ui.status.${s.status}`)}
                    </Badge>
                  </td>
                  <td className="p-2 text-end">{actions(s)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <ReceiptDialog
        orgId={orgId}
        saleId={receiptId}
        onClose={() => setReceiptId(null)}
      />
      <Dialog
        open={Boolean(confirmCancel)}
        onOpenChange={(open) => {
          if (!open && !cancelling) {
            setConfirmCancel(null)
            setCancelError(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("ui.cancelSale.title")}</DialogTitle>
            <DialogDescription>{t("ui.cancelSale.body")}</DialogDescription>
          </DialogHeader>
          {cancelError ? (
            <p className="text-sm text-destructive">{cancelError}</p>
          ) : null}
          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              variant="outline"
              disabled={Boolean(cancelling)}
              onClick={() => {
                setConfirmCancel(null)
                setCancelError(null)
              }}
            >
              {t("ui.cancelSale.dismiss")}
            </Button>
            <Button
              variant="destructive"
              disabled={Boolean(cancelling)}
              onClick={() => confirmCancel && cancel(confirmCancel)}
            >
              {cancelling
                ? t("ui.history.cancelling")
                : t("ui.cancelSale.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
