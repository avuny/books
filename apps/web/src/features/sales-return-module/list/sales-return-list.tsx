import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Textarea } from "@workspace/ui/components/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import {
  useSalesReturnAbilities,
  useSalesReturns,
  useDeleteReturnMutation,
  usePostReturnMutation,
  useReverseReturnMutation,
} from "../sales-return-api"
import { useSalesCreditNoteAbilities } from "../../sales-credit-note-module/sales-credit-note-api"
import { useSalesInvoices } from "../../sales-invoice-module/sales-invoice-api"
import { ReturnCreditNoteDialog } from "../credit/return-credit-note-dialog"
import type { SalesReturnDto } from "../types"

type Props = { orgId: string }

export function SalesReturnList({ orgId }: Props) {
  const { t, i18n } = useTranslation("sales-return")
  const abilities = useSalesReturnAbilities(orgId)
  const { returns, isLoading } = useSalesReturns(orgId)
  const postMutation = usePostReturnMutation(orgId)
  const reverseMutation = useReverseReturnMutation(orgId)
  const deleteMutation = useDeleteReturnMutation(orgId)
  const noteAbilities = useSalesCreditNoteAbilities(orgId)
  const { invoices } = useSalesInvoices(orgId)
  const [reversing, setReversing] = useState<SalesReturnDto | null>(null)
  const [crediting, setCrediting] = useState<SalesReturnDto | null>(null)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(parseApiError(e).message || null)
      return false
    }
  }

  const reverse = async () => {
    if (!reversing) return
    if (
      await run(() =>
        reverseMutation.mutateAsync({
          orgId,
          id: reversing.id,
          data: { reason: reason.trim() },
        })
      )
    ) {
      setReversing(null)
      setReason("")
    }
  }

  return (
    <div className="flex flex-col gap-4 p-6">
      <div>
        <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("ui.description")}</p>
      </div>
      {error && !reversing ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">…</p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {[
                  t("ui.number"),
                  t("ui.customer"),
                  t("ui.date"),
                  t("ui.delivery"),
                  t("ui.lines"),
                  t("ui.totalCost"),
                  t("ui.status"),
                  "",
                ].map((h, i) => (
                  <th key={i} className="px-3 py-2 text-start font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {returns.length === 0 ? (
                <tr className="border-t">
                  <td
                    colSpan={8}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    {t("ui.none")}
                  </td>
                </tr>
              ) : null}
              {returns.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{r.number}</td>
                  <td className="px-3 py-2">{r.customerName ?? ""}</td>
                  <td className="px-3 py-2">{r.returnDate}</td>
                  <td className="px-3 py-2">
                    {r.salesDeliveryNumber ?? r.salesDeliveryId}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{r.lines.length}</td>
                  <td className="px-3 py-2 tabular-nums">
                    {r.totalCost !== undefined
                      ? formatMinorAmount(
                          r.totalCost,
                          r.currency,
                          i18n.language
                        )
                      : "—"}
                  </td>
                  <td className="px-3 py-2">
                    {t(`labels.status.${r.status}`)}
                  </td>
                  <td className="flex gap-2 px-3 py-2">
                    {r.status === "DRAFT" && abilities.canPostReturn ? (
                      <Button
                        loading={postMutation.isPending}
                        size="sm"
                        variant="outline"
                        disabled={postMutation.isPending}
                        onClick={() =>
                          run(() =>
                            postMutation.mutateAsync({ orgId, id: r.id })
                          )
                        }
                      >
                        {t("ui.post")}
                      </Button>
                    ) : null}
                    {r.status === "DRAFT" && abilities.canDeleteReturn ? (
                      <Button
                        loading={deleteMutation.isPending}
                        size="sm"
                        variant="outline"
                        disabled={deleteMutation.isPending}
                        onClick={() =>
                          run(() =>
                            deleteMutation.mutateAsync({ orgId, id: r.id })
                          )
                        }
                      >
                        {t("ui.delete")}
                      </Button>
                    ) : null}
                    {r.status === "POSTED" &&
                    noteAbilities.canCreateNote &&
                    noteAbilities.canPostNote ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCrediting(r)}
                      >
                        {t("ui.creditNote.action")}
                      </Button>
                    ) : null}
                    {r.status === "POSTED" && abilities.canReverseReturn ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setReversing(r)}
                      >
                        {t("ui.reverse")}
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {crediting ? (
        <ReturnCreditNoteDialog
          orgId={orgId}
          salesReturn={crediting}
          invoices={invoices}
          onClose={() => setCrediting(null)}
        />
      ) : null}
      <Dialog
        open={Boolean(reversing)}
        onOpenChange={(o) => !o && setReversing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.reverseTitle")}</DialogTitle>
            <DialogDescription>
              {error ?? t("ui.reverseDescription")}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("ui.reason")}
            aria-label={t("ui.reason")}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReversing(null)}>
              {t("ui.cancel")}
            </Button>
            <Button
              loading={reverseMutation.isPending}
              onClick={reverse}
              disabled={reverseMutation.isPending || !reason.trim()}
            >
              {t("ui.reverse")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
