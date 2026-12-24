import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { formatMinorAmount } from "../purchase-order-module/lib/format-money"
import { CreateNoteDialog } from "./create-note-dialog"
import {
  useDeleteNoteMutation,
  usePendingSupplierCredits,
  usePostNoteMutation,
  useReverseNoteMutation,
  useSupplierCreditNoteAbilities,
  useSupplierCreditNotes,
} from "./supplier-credit-note-api"
import type { PendingSupplierCreditDto, SupplierCreditNoteDto } from "./types"

type Props = { orgId: string }

export function SupplierCreditNoteList({ orgId }: Props) {
  const { t, i18n } = useTranslation("supplier-credit-note")
  const abilities = useSupplierCreditNoteAbilities(orgId)
  const { notes, isLoading } = useSupplierCreditNotes(orgId)
  const pending = usePendingSupplierCredits(orgId)
  const post = usePostNoteMutation(orgId)
  const reverse = useReverseNoteMutation(orgId)
  const remove = useDeleteNoteMutation(orgId)
  const [crediting, setCrediting] = useState<PendingSupplierCreditDto | null>(
    null
  )
  const [reversing, setReversing] = useState<SupplierCreditNoteDto | null>(null)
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

  const doReverse = async () => {
    if (!reversing) return
    if (!reason.trim()) return setError(t("ui.reasonRequired"))
    if (
      await run(() =>
        reverse.mutateAsync({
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

  const currency = pending.items[0]?.currency ?? notes[0]?.currency ?? ""

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("ui.description")}</p>
      </div>
      {error && !reversing ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">{t("ui.pending.title")}</h2>
          {pending.items.length > 0 && currency ? (
            <span className="text-sm text-muted-foreground">
              {t("ui.pending.total", {
                amount: formatMinorAmount(
                  pending.total,
                  currency,
                  i18n.language
                ),
              })}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{t("ui.pending.help")}</p>
        {pending.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("ui.pending.none")}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {[
                    t("ui.supplier"),
                    t("ui.pending.return"),
                    t("ui.pending.receipt"),
                    t("ui.date"),
                    t("ui.pending.returned"),
                    t("ui.pending.credited"),
                    t("ui.pending.pending"),
                    "",
                  ].map((h, i) => (
                    <th key={i} className="px-3 py-2 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pending.items.map((p) => (
                  <tr key={p.purchaseReturnId} className="border-t">
                    <td className="px-3 py-2">{p.partyName ?? "-"}</td>
                    <td className="px-3 py-2">{p.purchaseReturnNumber}</td>
                    <td className="px-3 py-2">
                      {p.purchaseReceiptNumber ?? "-"}
                    </td>
                    <td className="px-3 py-2">{p.returnDate}</td>
                    <td className="px-3 py-2">
                      {formatMinorAmount(
                        p.returnedCostAmount,
                        p.currency,
                        i18n.language
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {formatMinorAmount(
                        p.creditedCostAmount,
                        p.currency,
                        i18n.language
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {formatMinorAmount(
                        p.pendingCostAmount,
                        p.currency,
                        i18n.language
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {abilities.canCreate ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setCrediting(p)}
                        >
                          {t("ui.pending.record")}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">{t("ui.notes")}</h2>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">…</p>
        ) : notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("ui.none")}</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {[
                    t("ui.number"),
                    t("ui.supplier"),
                    t("ui.date"),
                    t("ui.reference"),
                    t("ui.total"),
                    t("ui.unapplied"),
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
                {notes.map((n) => (
                  <tr key={n.id} className="border-t">
                    <td className="px-3 py-2">{n.number}</td>
                    <td className="px-3 py-2">{n.partyName ?? "-"}</td>
                    <td className="px-3 py-2">{n.creditDate}</td>
                    <td className="px-3 py-2">{n.supplierReference ?? "-"}</td>
                    <td className="px-3 py-2">
                      {formatMinorAmount(
                        n.totalAmount,
                        n.currency,
                        i18n.language
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {n.status === "POSTED"
                        ? formatMinorAmount(
                            n.unappliedAmount,
                            n.currency,
                            i18n.language
                          )
                        : "-"}
                    </td>
                    <td className="px-3 py-2">
                      {t(`labels.status.${n.status}`)}
                    </td>
                    <td className="flex gap-2 px-3 py-2">
                      {n.status === "DRAFT" && abilities.canPost ? (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={post.isPending}
                          disabled={post.isPending}
                          onClick={() =>
                            run(() => post.mutateAsync({ orgId, id: n.id }))
                          }
                        >
                          {t("ui.post")}
                        </Button>
                      ) : null}
                      {n.status === "DRAFT" && abilities.canDelete ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={remove.isPending}
                          onClick={() =>
                            run(() => remove.mutateAsync({ orgId, id: n.id }))
                          }
                        >
                          {t("ui.delete")}
                        </Button>
                      ) : null}
                      {n.status === "POSTED" && abilities.canReverse ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setReversing(n)}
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
      </section>

      {crediting ? (
        <CreateNoteDialog
          orgId={orgId}
          pending={crediting}
          onClose={() => setCrediting(null)}
        />
      ) : null}

      <Dialog open={!!reversing} onOpenChange={(o) => !o && setReversing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.reverseTitle")}</DialogTitle>
            <DialogDescription>
              {error ?? t("ui.reverseDescription")}
            </DialogDescription>
          </DialogHeader>
          <Input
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
              loading={reverse.isPending}
              disabled={reverse.isPending}
              onClick={doReverse}
            >
              {t("ui.reverse")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
