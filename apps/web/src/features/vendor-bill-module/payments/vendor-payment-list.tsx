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
  useDeletePaymentMutation,
  useInvalidateVendorBills,
  usePostPaymentMutation,
  useReversePaymentMutation,
  useVendorBillAbilities,
  useVendorPayments,
} from "../vendor-bill-api"
import type { VendorPaymentDto } from "../types"

type Props = { orgId: string }

export function VendorPaymentList({ orgId }: Props) {
  const { t, i18n } = useTranslation("vendor-bill")
  const { t: tp } = useTranslation("vendor-payment")
  const abilities = useVendorBillAbilities(orgId)
  const { payments, isLoading } = useVendorPayments(orgId)
  const postMutation = usePostPaymentMutation(orgId)
  const reverseMutation = useReversePaymentMutation(orgId)
  const deleteMutation = useDeletePaymentMutation(orgId)
  const invalidateBills = useInvalidateVendorBills(orgId)
  const [reversing, setReversing] = useState<VendorPaymentDto | null>(null)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)

  // #1651: every payment action also refreshes the bills it touches, so a bill detail opened within the
  // 30s staleTime window does not show the figures from before the payment.
  const run = async (
    fn: () => Promise<unknown>,
    payment?: VendorPaymentDto
  ) => {
    setError(null)
    try {
      await fn()
      if (payment)
        await invalidateBills(payment.allocations.map((a) => a.vendorBillId))
      return true
    } catch (e) {
      setError(parseApiError(e).message || null)
      return false
    }
  }

  const reverse = async () => {
    if (!reversing) return
    if (
      await run(
        () =>
          reverseMutation.mutateAsync({
            orgId,
            id: reversing.id,
            data: { reason: reason.trim() },
          }),
        reversing
      )
    ) {
      setReversing(null)
      setReason("")
    }
  }

  return (
    <div className="flex flex-col gap-4 p-6">
      <div>
        <h1 className="text-xl font-semibold">{t("ui.payments.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("ui.payments.description")}
        </p>
      </div>
      {error && !reversing ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">…</p>
      ) : payments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("ui.payments.none")}</p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {[
                  t("ui.payments.number"),
                  t("ui.payments.supplier"),
                  t("ui.payments.date"),
                  t("ui.payments.method"),
                  t("ui.payments.amount"),
                  t("ui.payments.bills"),
                  t("ui.payments.status"),
                  "",
                ].map((h, i) => (
                  <th key={i} className="px-3 py-2 text-start font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{p.number}</td>
                  <td className="px-3 py-2">{p.partyName ?? ""}</td>
                  <td className="px-3 py-2">{p.paymentDate}</td>
                  <td className="px-3 py-2">
                    {tp(`labels.method.${p.method}`)}
                  </td>
                  <td className="px-3 py-2">
                    {formatMinorAmount(p.amount, p.currency, i18n.language)}
                  </td>
                  <td className="px-3 py-2">
                    {p.allocations
                      .map((a) => a.vendorBillNumber ?? a.vendorBillId)
                      .join(", ")}
                  </td>
                  <td className="px-3 py-2">
                    {tp(`labels.status.${p.status}`)}
                  </td>
                  <td className="flex gap-2 px-3 py-2">
                    {p.status === "DRAFT" && abilities.canPostPayment ? (
                      <Button
                        loading={postMutation.isPending}
                        size="sm"
                        variant="outline"
                        disabled={postMutation.isPending}
                        onClick={() =>
                          run(
                            () => postMutation.mutateAsync({ orgId, id: p.id }),
                            p
                          )
                        }
                      >
                        {t("ui.payments.post")}
                      </Button>
                    ) : null}
                    {p.status === "DRAFT" && abilities.canDeletePayment ? (
                      <Button
                        loading={deleteMutation.isPending}
                        size="sm"
                        variant="outline"
                        disabled={deleteMutation.isPending}
                        onClick={() =>
                          run(
                            () =>
                              deleteMutation.mutateAsync({ orgId, id: p.id }),
                            p
                          )
                        }
                      >
                        {t("ui.payments.delete")}
                      </Button>
                    ) : null}
                    {p.status === "POSTED" && abilities.canReversePayment ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setReversing(p)}
                      >
                        {t("ui.payments.reverse")}
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog
        open={Boolean(reversing)}
        onOpenChange={(o) => !o && setReversing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.payments.reverseTitle")}</DialogTitle>
            <DialogDescription>
              {error ?? t("ui.payments.reverseDescription")}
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
              {t("ui.payments.reverse")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
