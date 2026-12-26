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
import { formatQuantity } from "@/lib/format-quantity"
import {
  useCreateReturnMutation,
  useDeleteReturnMutation,
  usePostReturnMutation,
  usePurchaseReturnAbilities,
  usePurchaseReturns,
  useReturnableLines,
  useReverseReturnMutation,
} from "./purchase-return-api"
import {
  buildReturnPayload,
  type ReturnLineInput,
} from "./build-return-payload"
import { refusalFigures } from "./refusal-figures"
import type { PurchaseReturnDto, PurchaseReturnRefusal } from "./types"

type ReceiptLike = {
  id: string
  number: string
  lines: {
    id: string
    itemName?: string | null
    locationId: string
    unitSymbol?: string | null
  }[]
}
type Props = { orgId: string; receipt: ReceiptLike; onClose: () => void }

const today = () => new Date().toISOString().slice(0, 10)
const EMPTY: ReturnLineInput = { quantity: "", against: "UNBILLED" }

/**
 * Returns of one posted receipt: the list with post, reverse and delete, and a form for a new draft.
 * Cost is never typed here. The stock engine decides it when the return is posted.
 */
export function ReceiptReturnsDialog({ orgId, receipt, onClose }: Props) {
  const { t, i18n } = useTranslation("purchase-return")
  const abilities = usePurchaseReturnAbilities(orgId)
  const { returns } = usePurchaseReturns(orgId, receipt.id)
  const { lines: returnable } = useReturnableLines(orgId, receipt.id)
  const create = useCreateReturnMutation(orgId, receipt.id)
  const post = usePostReturnMutation(orgId, receipt.id)
  const reverse = useReverseReturnMutation(orgId, receipt.id)
  const remove = useDeleteReturnMutation(orgId, receipt.id)

  const [creating, setCreating] = useState(false)
  const [date, setDate] = useState(today())
  const [reason, setReason] = useState("")
  const [rows, setRows] = useState<Record<string, ReturnLineInput>>({})
  const [reversing, setReversing] = useState<PurchaseReturnDto | null>(null)
  const [reverseReason, setReverseReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  // The figures a refusal was decided on (#1652). The message says what is wrong; this says how much is left,
  // and it comes from the refusal itself rather than from the returnable call, which can be a moment older.
  const [refusal, setRefusal] = useState<{
    refusal: PurchaseReturnRefusal
    code?: string
  } | null>(null)

  const setRow = (id: string, patch: Partial<ReturnLineInput>) =>
    setRows((m) => ({ ...m, [id]: { ...(m[id] ?? EMPTY), ...patch } }))
  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    setRefusal(null)
    try {
      await fn()
      return true
    } catch (e) {
      const parsed = parseApiError(e)
      const figures = (
        parsed.meta as { refusal?: PurchaseReturnRefusal } | undefined
      )?.refusal
      if (figures) setRefusal({ refusal: figures, code: parsed.code })
      setError(parsed.message || null)
      return false
    }
  }

  const refusalText = ({
    refusal: r,
    code,
  }: {
    refusal: PurchaseReturnRefusal
    code?: string
  }) => {
    const f = refusalFigures(r, code)
    if (f.kind === "both")
      return t("ui.remainingBoth", {
        billed: formatQuantity(f.billed),
        unbilled: formatQuantity(f.unbilled),
      })
    if (f.kind === "unbilledOnly")
      return t("ui.remainingUnbilled", { unbilled: formatQuantity(f.unbilled) })
    return t("ui.remainingAgainst", { remaining: formatQuantity(f.remaining) })
  }

  const submitCreate = async () => {
    const built = buildReturnPayload({ date, reason }, receipt.lines, rows)
    if (!built.ok)
      return setError(
        built.reason === "quantity"
          ? t("ui.invalidQty")
          : t("ui.nothingToReturn")
      )
    if (
      await run(() =>
        create.mutateAsync({ orgId, id: receipt.id, data: built.data })
      )
    ) {
      setCreating(false)
      setRows({})
      setReason("")
    }
  }

  const submitReverse = async () => {
    if (!reversing) return
    if (!reverseReason.trim()) return setError(t("ui.reasonRequired"))
    if (
      await run(() =>
        reverse.mutateAsync({
          orgId,
          id: reversing.id,
          data: { reason: reverseReason.trim() },
        })
      )
    ) {
      setReversing(null)
      setReverseReason("")
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("ui.title", { number: receipt.number })}</DialogTitle>
          <DialogDescription>{error ?? t("ui.description")}</DialogDescription>
        </DialogHeader>

        {refusal ? (
          <p
            className="text-sm font-medium text-destructive"
            data-testid="return-refusal-figures"
          >
            {refusalText(refusal)}
          </p>
        ) : null}

        {reversing ? (
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {t("ui.reverseDescription", { number: reversing.number })}
            </p>
            <Input
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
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
                onClick={submitReverse}
              >
                {t("ui.reverse")}
              </Button>
            </DialogFooter>
          </div>
        ) : creating ? (
          <div className="flex min-w-0 flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label={t("ui.date")}
              />
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("ui.reason")}
                aria-label={t("ui.reason")}
              />
            </div>
            <div className="min-w-0 overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    {[
                      t("ui.item"),
                      t("ui.notBilledLeft"),
                      t("ui.billedLeft"),
                      t("ui.quantity"),
                      t("ui.against"),
                    ].map((h) => (
                      <th key={h} className="px-3 py-2 text-start font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {receipt.lines.map((line) => {
                    const room = returnable.find(
                      (r) => r.purchaseReceiptLineId === line.id
                    )
                    const row = rows[line.id] ?? EMPTY
                    return (
                      <tr key={line.id} className="border-t">
                        <td className="break-words px-3 py-2">
                          {line.itemName ?? line.id}
                        </td>
                        <td className="px-3 py-2">
                          {room
                            ? formatQuantity(room.unbilledReturnableBaseQty)
                            : "…"}
                        </td>
                        <td className="px-3 py-2">
                          {room
                            ? formatQuantity(room.billedReturnableBaseQty)
                            : "…"}
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            value={row.quantity}
                            inputMode="decimal"
                            onChange={(e) =>
                              setRow(line.id, { quantity: e.target.value })
                            }
                            aria-label={t("ui.quantity")}
                            className="w-28"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className="h-9 rounded-md border bg-background px-2 text-sm"
                            value={row.against}
                            aria-label={t("ui.against")}
                            onChange={(e) =>
                              setRow(line.id, {
                                against: e.target
                                  .value as ReturnLineInput["against"],
                              })
                            }
                          >
                            <option value="UNBILLED">
                              {t("labels.against.UNBILLED")}
                            </option>
                            <option value="BILLED">
                              {t("labels.against.BILLED")}
                            </option>
                          </select>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">{t("ui.costNote")}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreating(false)}>
                {t("ui.cancel")}
              </Button>
              <Button
                loading={create.isPending}
                disabled={create.isPending}
                onClick={submitCreate}
              >
                {t("ui.saveDraft")}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            {returns.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("ui.none")}</p>
            ) : (
              <div className="min-w-0 overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      {[
                        t("ui.number"),
                        t("ui.date"),
                        t("ui.cost"),
                        t("ui.status"),
                        "",
                      ].map((h, i) => (
                        <th
                          key={i}
                          className="px-3 py-2 text-start font-medium"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {returns.map((r) => (
                      <tr key={r.id} className="border-t">
                        <td className="px-3 py-2">{r.number}</td>
                        <td className="px-3 py-2">{r.returnDate}</td>
                        <td className="px-3 py-2">
                          {r.status === "DRAFT"
                            ? "-"
                            : formatMinorAmount(
                                r.totalCost,
                                r.currency,
                                i18n.language
                              )}
                        </td>
                        <td className="px-3 py-2">
                          {t(`labels.status.${r.status}`)}
                        </td>
                        <td className="flex gap-2 px-3 py-2">
                          {r.status === "DRAFT" && abilities.canPost ? (
                            <Button
                              size="sm"
                              variant="outline"
                              loading={post.isPending}
                              disabled={post.isPending}
                              onClick={() =>
                                run(() => post.mutateAsync({ orgId, id: r.id }))
                              }
                            >
                              {t("ui.post")}
                            </Button>
                          ) : null}
                          {r.status === "DRAFT" && abilities.canDelete ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={remove.isPending}
                              onClick={() =>
                                run(() =>
                                  remove.mutateAsync({ orgId, id: r.id })
                                )
                              }
                            >
                              {t("ui.delete")}
                            </Button>
                          ) : null}
                          {r.status === "POSTED" && abilities.canReverse ? (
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
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                {t("ui.close")}
              </Button>
              {abilities.canCreate ? (
                <Button onClick={() => setCreating(true)}>{t("ui.new")}</Button>
              ) : null}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
