import { useEffect, useState } from "react"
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

import {
  useCreateInvoiceMutation,
  useInvoiceableLines,
} from "../sales-invoice-api"
import {
  buildOrderInvoiceLines,
  defaultQuantities,
  groupByDelivery,
  trimQty,
} from "./build-order-invoice"

type Props = {
  orgId: string
  orderId: string
  orderNumber: string
  open: boolean
  onClose: () => void
  onCreated: (invoiceId: string) => void
}

const today = () => new Date().toISOString().slice(0, 10)

/** Bills lines from several posted deliveries of one order on a single draft invoice. */
export function CreateInvoiceFromOrderDialog({
  orgId,
  orderId,
  orderNumber,
  open,
  onClose,
  onCreated,
}: Props) {
  const { t } = useTranslation("sales-invoice")
  const { lines, isLoading } = useInvoiceableLines(orgId, orderId, open)
  const mutation = useCreateInvoiceMutation(orgId)
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [dueDate, setDueDate] = useState("")
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [badLine, setBadLine] = useState<string | null>(null)

  // Each time the picker opens, or the list of billable lines changes, start from what is left to bill.
  useEffect(() => {
    if (open) {
      setTyped(defaultQuantities(lines))
      setError(null)
      setBadLine(null)
    }
  }, [open, lines])

  const groups = groupByDelivery(lines)

  const submit = async () => {
    setError(null)
    setBadLine(null)
    const built = buildOrderInvoiceLines(lines, typed)
    if (!built.ok) {
      setBadLine(built.lineId ?? null)
      setError(t(`ui.fromOrder.error.${built.reason}`))
      return
    }
    try {
      const res = await mutation.mutateAsync({
        orgId,
        data: {
          salesOrderId: orderId,
          invoiceDate,
          dueDate: dueDate || null,
          lines: built.lines,
        },
      })
      const id = (res as { data?: { id?: string } }).data?.id
      onClose()
      if (id) onCreated(id)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t("ui.fromOrder.title", { number: orderNumber })}
          </DialogTitle>
          <DialogDescription role={error ? "alert" : undefined}>
            {error ?? t("ui.fromOrder.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("ui.fromDelivery.invoiceDate")}
            </span>
            <Input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              aria-label={t("ui.fromDelivery.invoiceDate")}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("ui.fromDelivery.dueDate")}
            </span>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label={t("ui.fromDelivery.dueDate")}
            />
          </label>
        </div>
        {!isLoading && groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("ui.fromOrder.empty")}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map((g) => (
              <section
                key={g.id}
                className="flex flex-col gap-2"
                aria-label={g.number}
              >
                <h3 className="text-sm font-semibold">
                  {t("ui.fromOrder.delivery", { number: g.number })}
                </h3>
                {g.lines.map((l) => (
                  <div
                    key={l.salesDeliveryLineId}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-md border p-2 text-sm ${badLine === l.salesDeliveryLineId ? "border-destructive" : ""}`}
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">
                        {l.itemName ?? l.itemId}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("ui.fromOrder.left")}:{" "}
                        {trimQty(l.uninvoicedQuantity)} {l.unitSymbol ?? ""}
                      </span>
                    </div>
                    <Input
                      className="w-28"
                      inputMode="decimal"
                      value={typed[l.salesDeliveryLineId] ?? ""}
                      onChange={(e) =>
                        setTyped((p) => ({
                          ...p,
                          [l.salesDeliveryLineId]: e.target.value,
                        }))
                      }
                      aria-label={`${l.itemName ?? l.itemId} ${g.number}`}
                      aria-invalid={badLine === l.salesDeliveryLineId}
                    />
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            loading={mutation.isPending}
            onClick={submit}
            disabled={mutation.isPending || !invoiceDate || groups.length === 0}
          >
            {mutation.isPending
              ? t("ui.fromDelivery.creating")
              : t("ui.fromDelivery.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
