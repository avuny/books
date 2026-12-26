import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Textarea } from "@workspace/ui/components/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { useValidationMessages } from "@/features/lib/forms/use-validation-messages"
import { validationMessage } from "@/features/lib/forms/validation-messages"

import { useUpdateInvoiceMutation } from "../sales-invoice-api"
import type { SalesInvoiceDto } from "../types"
import { buildInvoiceUpdate, type InvoiceEditValues } from "./build-update"

type Props = { orgId: string; invoice: SalesInvoiceDto; onClose: () => void }

/** Edits a DRAFT invoice: dates, notes, and the billed quantity of each delivery line (0 removes the line). */
export function EditInvoiceDialog({ orgId, invoice, onClose }: Props) {
  const validationMessages = useValidationMessages()
  const { t } = useTranslation("sales-invoice")
  const mutation = useUpdateInvoiceMutation(orgId)
  const [error, setError] = useState<string | null>(null)
  const [values, setValues] = useState<InvoiceEditValues>({
    invoiceDate: invoice.invoiceDate,
    dueDate: invoice.dueDate ?? "",
    notes: invoice.notes ?? "",
    lines: invoice.lines.map((l) => ({
      salesDeliveryLineId: l.salesDeliveryLineId,
      quantity: l.quantity,
      description: l.description ?? "",
    })),
  })
  const setLine = (
    i: number,
    patch: Partial<InvoiceEditValues["lines"][number]>
  ) =>
    setValues((v) => ({
      ...v,
      lines: v.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    }))

  const submit = async () => {
    setError(null)
    const built = buildInvoiceUpdate(values)
    if (!built.ok) {
      setError(validationMessage({ code: built.code }, validationMessages))
      return
    }
    try {
      await mutation.mutateAsync({ orgId, id: invoice.id, data: built.data })
      onClose()
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {/* A draft holds no number until it is issued (#2145), so the title names its state instead. */}
            {t("ui.edit.title", {
              number: invoice.number ?? t(`labels.status.${invoice.status}`),
            })}
          </DialogTitle>
          <DialogDescription role={error ? "alert" : undefined}>
            {error ?? t("ui.edit.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("ui.invoiceDate")}
            </span>
            <Input
              type="date"
              value={values.invoiceDate}
              onChange={(e) =>
                setValues({ ...values, invoiceDate: e.target.value })
              }
              aria-label={t("ui.invoiceDate")}
              title={t("ui.invoiceDate")}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("ui.dueDate")}
            </span>
            <Input
              type="date"
              value={values.dueDate}
              onChange={(e) =>
                setValues({ ...values, dueDate: e.target.value })
              }
              aria-label={t("ui.dueDate")}
              title={t("ui.dueDate")}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("ui.notes")}
            </span>
            <Textarea
              value={values.notes}
              onChange={(e) => setValues({ ...values, notes: e.target.value })}
              placeholder={t("ui.notes")}
              aria-label={t("ui.notes")}
            />
          </label>
          {invoice.lines.map((l, i) => (
            <div
              key={l.id}
              className="grid grid-cols-[1fr_8rem] items-center gap-2"
            >
              <span className="text-sm break-words">
                {l.itemName ?? l.itemId}{" "}
                {l.salesDeliveryNumber ? `(${l.salesDeliveryNumber})` : ""}{" "}
                {l.unitSymbol ?? ""}
              </span>
              <Input
                inputMode="decimal"
                value={values.lines[i]!.quantity}
                onChange={(e) => setLine(i, { quantity: e.target.value })}
                aria-label={t("ui.edit.qtyFor", {
                  item: l.itemName ?? l.itemId,
                })}
              />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            loading={mutation.isPending}
            onClick={submit}
            disabled={mutation.isPending || !values.invoiceDate}
          >
            {t("ui.edit.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
