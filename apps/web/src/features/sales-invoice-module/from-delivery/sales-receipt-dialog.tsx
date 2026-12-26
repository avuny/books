import { useState } from "react"
import { Printer } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { SalesReceiptDto } from "@avuny/contracts"
import { useGetOrganization } from "@/api"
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

import { SalesReceiptDocumentView } from "../receipt"
import { useSalesReceiptMutation } from "../sales-invoice-api"

type Props = {
  orgId: string
  deliveryId: string | null
  deliveryNumber: string
  onClose: () => void
  onCreated: (invoiceId: string) => void
}

const today = () => new Date().toISOString().slice(0, 10)

/**
 * POS style: invoices the delivery, posts the invoice and records a posted payment in one step.
 *
 * The receipt the server returns is the only copy of that document the product will ever hold — there is
 * no stored receipt and no endpoint to fetch one later — so the dialog shows it as soon as it exists,
 * with the print action beside it, instead of navigating away and leaving the customer without paper
 * (#1936). The invoice is still one button away for anyone who wants the full document.
 */
export function SalesReceiptDialog({
  orgId,
  deliveryId,
  deliveryNumber,
  onClose,
  onCreated,
}: Props) {
  const { t } = useTranslation("sales-invoice")
  const org = useGetOrganization(orgId)
  const mutation = useSalesReceiptMutation(orgId)
  const [date, setDate] = useState(today())
  const [method, setMethod] = useState<"cash" | "bank">("cash")
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<SalesReceiptDto | null>(null)

  const submit = async () => {
    if (!deliveryId) return
    setError(null)
    try {
      const res = await mutation.mutateAsync({
        orgId,
        id: deliveryId,
        data: { invoiceDate: date, method },
      })
      const created = (res as { data?: SalesReceiptDto }).data
      if (created?.invoice?.id) {
        setReceipt(created)
        return
      }
      // No receipt in the response: fall back to the old behaviour rather than showing an empty document.
      const id = (res as { data?: { invoice?: { id?: string } } }).data?.invoice
        ?.id
      onClose()
      if (id) onCreated(id)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const close = () => {
    setReceipt(null)
    setError(null)
    onClose()
  }

  const openInvoice = () => {
    const invoiceId = receipt?.invoice.id
    setReceipt(null)
    onClose()
    if (invoiceId) onCreated(invoiceId)
  }

  return (
    <Dialog open={Boolean(deliveryId)} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        {receipt ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("ui.receiptDocument.title")}</DialogTitle>
              <DialogDescription className="sr-only">
                {t("ui.receiptDocument.description")}
              </DialogDescription>
            </DialogHeader>
            <SalesReceiptDocumentView
              invoice={receipt.invoice}
              payment={receipt.payment}
              organizationName={org.data?.data?.name}
            />
            <DialogFooter className="gap-2 sm:justify-between">
              <Button variant="outline" onClick={openInvoice}>
                {t("ui.receiptDocument.openInvoice")}
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={close}>
                  {t("ui.cancel")}
                </Button>
                <Button onClick={() => window.print()}>
                  <Printer className="size-4" />
                  {t("ui.print.action")}
                </Button>
              </div>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {t("ui.receipt.title", { number: deliveryNumber })}
              </DialogTitle>
              <DialogDescription>
                {error ?? t("ui.receipt.description")}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label={t("ui.receipt.date")}
                title={t("ui.receipt.date")}
              />
              <select
                className="h-9 rounded-md border bg-background px-2 text-sm"
                value={method}
                onChange={(e) => setMethod(e.target.value as "cash" | "bank")}
                aria-label={t("ui.receipt.method")}
              >
                <option value="cash">{t("ui.receipt.cash")}</option>
                <option value="bank">{t("ui.receipt.bank")}</option>
              </select>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={close}>
                {t("ui.cancel")}
              </Button>
              <Button
                loading={mutation.isPending}
                onClick={submit}
                disabled={mutation.isPending || !date}
              >
                {mutation.isPending
                  ? t("ui.receipt.creating")
                  : t("ui.receipt.confirm")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
