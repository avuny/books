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

import {
  bpsToPercent,
  currencyDigits,
  fromMinorUnits,
} from "../../purchase-order-module/lib/money-input"
import { useUpdateBillMutation } from "../vendor-bill-api"
import type { VendorBillDto } from "../types"
import { buildBillUpdate, type BillEditValues } from "./build-update"

type Props = { orgId: string; bill: VendorBillDto; onClose: () => void }

/** Edits a DRAFT bill to match the supplier invoice: number, dates, notes, and per line quantity, net amount and tax rate. */
export function EditBillDialog({ orgId, bill, onClose }: Props) {
  const validationMessages = useValidationMessages()
  const { t } = useTranslation("vendor-bill")
  const mutation = useUpdateBillMutation(orgId)
  const digits = currencyDigits(bill.currency)
  const [error, setError] = useState<string | null>(null)
  const [values, setValues] = useState<BillEditValues>({
    supplierInvoiceNumber: bill.supplierInvoiceNumber ?? "",
    invoiceDate: bill.invoiceDate,
    dueDate: bill.dueDate ?? "",
    notes: bill.notes ?? "",
    lines: bill.lines.map((l) => ({
      purchaseReceiptLineId: l.purchaseReceiptLineId,
      billedQty: l.billedQty,
      netAmount: fromMinorUnits(
        l.taxCodeId ? (l.taxInputAmount ?? l.netAmount) : l.netAmount,
        digits
      ),
      taxRate: bpsToPercent(l.taxRateBps),
      taxCodeId: l.taxCodeId,
      description: l.description ?? "",
    })),
  })
  const setLine = (
    i: number,
    patch: Partial<BillEditValues["lines"][number]>
  ) =>
    setValues((v) => ({
      ...v,
      lines: v.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    }))

  const submit = async () => {
    setError(null)
    const built = buildBillUpdate(values, digits)
    if (!built.ok) {
      setError(
        built.message === "invalid-money" || built.message === "invalid-rate"
          ? t(`ui.edit.${built.message}`)
          : validationMessage({ code: built.code }, validationMessages)
      )
      return
    }
    try {
      await mutation.mutateAsync({ orgId, id: bill.id, data: built.data })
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
            {t("ui.edit.title", { number: bill.number })}
          </DialogTitle>
          <DialogDescription role={error ? "alert" : undefined}>
            {error ?? t("ui.edit.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("ui.invoiceNo")}
            </span>
            <Input
              value={values.supplierInvoiceNumber}
              onChange={(e) =>
                setValues({ ...values, supplierInvoiceNumber: e.target.value })
              }
              placeholder={t("ui.invoiceNo")}
              aria-label={t("ui.invoiceNo")}
            />
          </label>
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
          {bill.lines.map((l, i) => {
            const item = l.itemName ?? l.itemId
            return (
              <fieldset
                key={l.id}
                className="flex flex-col gap-2 rounded-md border p-2"
              >
                <legend className="px-1 text-sm">
                  {item}{" "}
                  {l.purchaseReceiptNumber
                    ? `(${l.purchaseReceiptNumber})`
                    : ""}{" "}
                  {l.unitSymbol ?? ""}
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">
                      {t("ui.qty")}
                    </span>
                    <Input
                      inputMode="decimal"
                      value={values.lines[i]!.billedQty}
                      onChange={(e) =>
                        setLine(i, { billedQty: e.target.value })
                      }
                      aria-label={t("ui.edit.qtyFor", { item })}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">
                      {t("ui.net")}
                    </span>
                    <Input
                      inputMode="decimal"
                      value={values.lines[i]!.netAmount}
                      onChange={(e) =>
                        setLine(i, { netAmount: e.target.value })
                      }
                      aria-label={t("ui.edit.netFor", { item })}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">
                      {t("ui.tax")}
                    </span>
                    <Input
                      inputMode="decimal"
                      value={values.lines[i]!.taxRate}
                      disabled={Boolean(values.lines[i]!.taxCodeId)}
                      onChange={(e) => setLine(i, { taxRate: e.target.value })}
                      aria-label={t("ui.edit.taxFor", { item })}
                    />
                  </label>
                </div>
              </fieldset>
            )
          })}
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
