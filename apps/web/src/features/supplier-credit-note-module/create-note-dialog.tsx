import { useMemo, useState } from "react"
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

import { currencyDigits } from "../purchase-order-module/lib/money-input"
import { formatMinorAmount } from "../purchase-order-module/lib/format-money"
import { formatQuantity } from "@/lib/format-quantity"
import {
  useCreateNoteMutation,
  usePostedBillsOfSupplier,
  useReturnsOfReceipt,
} from "./supplier-credit-note-api"
import { buildNotePayload, type NoteLineInput } from "./build-note-payload"
import type { PendingSupplierCreditDto } from "./types"

type Props = {
  orgId: string
  pending: PendingSupplierCreditDto
  onClose: () => void
}

const today = () => new Date().toISOString().slice(0, 10)

/**
 * Records the credit note the supplier sent for one posted return. Only the billed lines of the return can be credited.
 * The tax rate and the credit limit come from the original bill line on the server, so the form asks for quantity and net value only.
 */
export function CreateNoteDialog({ orgId, pending, onClose }: Props) {
  const { t, i18n } = useTranslation("supplier-credit-note")
  const digits = currencyDigits(pending.currency)
  const returns = useReturnsOfReceipt(orgId, pending.purchaseReceiptId)
  const { bills, isLoading } = usePostedBillsOfSupplier(orgId, pending.partyId)
  const create = useCreateNoteMutation(orgId)
  const [date, setDate] = useState(today())
  const [reference, setReference] = useState("")
  const [reason, setReason] = useState("")
  const [rows, setRows] = useState<Record<string, NoteLineInput>>({})
  const [error, setError] = useState<string | null>(null)

  const sources = useMemo(() => {
    const ret = returns.find((r) => r.id === pending.purchaseReturnId)
    return (ret?.lines ?? [])
      .filter((l) => l.against === "BILLED")
      .map((l) => {
        const bill = bills.find((b) =>
          b.lines.some(
            (bl) => bl.purchaseReceiptLineId === l.purchaseReceiptLineId
          )
        )
        const billLine = bill?.lines.find(
          (bl) => bl.purchaseReceiptLineId === l.purchaseReceiptLineId
        )
        return {
          line: l,
          bill,
          billLine,
          purchaseReturnLineId: l.id,
          vendorBillLineId: billLine?.id ?? null,
        }
      })
  }, [returns, bills, pending.purchaseReturnId])

  const setRow = (
    id: string,
    patch: Partial<NoteLineInput>,
    quantity: string
  ) =>
    setRows((m) => ({
      ...m,
      [id]: { ...(m[id] ?? { quantity, creditValue: "" }), ...patch },
    }))

  const submit = async () => {
    setError(null)
    const withQty = Object.fromEntries(
      sources.map((s) => [
        s.purchaseReturnLineId,
        {
          quantity: rows[s.purchaseReturnLineId]?.quantity ?? s.line.quantity,
          creditValue: rows[s.purchaseReturnLineId]?.creditValue ?? "",
        },
      ])
    )
    const built = buildNotePayload(
      { date, supplierReference: reference, reason },
      sources,
      withQty,
      digits
    )
    if (!built.ok) {
      return setError(
        built.reason === "quantity"
          ? t("ui.dialog.invalidQty")
          : built.reason === "value"
            ? t("ui.dialog.invalidValue")
            : built.reason === "billLine"
              ? t("ui.dialog.noBillLine")
              : t("ui.dialog.nothing")
      )
    }
    try {
      await create.mutateAsync({ orgId, data: built.data })
      onClose()
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {t("ui.dialog.title", { number: pending.purchaseReturnNumber })}
          </DialogTitle>
          <DialogDescription>
            {error ??
              t("ui.dialog.description", {
                amount: formatMinorAmount(
                  pending.pendingCostAmount,
                  pending.currency,
                  i18n.language
                ),
              })}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label={t("ui.dialog.date")}
          />
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={t("ui.dialog.reference")}
            aria-label={t("ui.dialog.reference")}
          />
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("ui.reason")}
            aria-label={t("ui.reason")}
          />
        </div>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">…</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {[
                    t("ui.dialog.item"),
                    t("ui.dialog.returned"),
                    t("ui.dialog.bill"),
                    t("ui.dialog.quantity"),
                    t("ui.dialog.creditValue", { currency: pending.currency }),
                  ].map((h) => (
                    <th key={h} className="px-3 py-2 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => {
                  const row = rows[s.purchaseReturnLineId]
                  return (
                    <tr key={s.purchaseReturnLineId} className="border-t">
                      <td className="px-3 py-2">
                        {s.line.itemName ?? s.line.itemId}
                      </td>
                      <td className="px-3 py-2">
                        {formatQuantity(s.line.quantity)}
                      </td>
                      <td className="px-3 py-2">
                        {s.bill?.number ?? t("ui.dialog.noBill")}
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          className="w-24"
                          inputMode="decimal"
                          value={row?.quantity ?? s.line.quantity}
                          onChange={(e) =>
                            setRow(
                              s.purchaseReturnLineId,
                              { quantity: e.target.value },
                              s.line.quantity
                            )
                          }
                          aria-label={t("ui.dialog.quantity")}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          className="w-32"
                          inputMode="decimal"
                          value={row?.creditValue ?? ""}
                          disabled={s.vendorBillLineId === null}
                          onChange={(e) =>
                            setRow(
                              s.purchaseReturnLineId,
                              { creditValue: e.target.value },
                              s.line.quantity
                            )
                          }
                          aria-label={t("ui.dialog.creditValue", {
                            currency: pending.currency,
                          })}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t("ui.dialog.note")}</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            loading={create.isPending}
            disabled={create.isPending || isLoading}
            onClick={submit}
          >
            {t("ui.dialog.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
