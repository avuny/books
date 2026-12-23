import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import { useSalesInvoices } from "../sales-invoice-api"
import { eligibleInvoices } from "./eligible-invoices"
import type { SalesInvoiceDto } from "../types"

type Props = {
  orgId: string
  title: string
  description: string
  noneLabel: string
  cancelLabel: string
  onPick: (invoice: SalesInvoiceDto) => void
  onClose: () => void
}

/**
 * Picks one posted invoice with money still owed, for the create paths that
 * start from a list (credit notes, customer payments) instead of the invoice
 * detail. Fully paid invoices are not offered: neither a payment nor a credit
 * can exceed what is still owed (#1554, ruling (b)).
 */
export function InvoicePickerDialog({
  orgId,
  title,
  description,
  noneLabel,
  cancelLabel,
  onPick,
  onClose,
}: Props) {
  const { i18n } = useTranslation()
  const { invoices, isLoading } = useSalesInvoices(orgId)
  const open = eligibleInvoices(invoices)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">…</p>
        ) : open.length === 0 ? (
          <p className="text-sm text-muted-foreground">{noneLabel}</p>
        ) : (
          <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
            {open.map((b) => (
              <Button
                key={b.id}
                variant="outline"
                className="min-w-0 justify-between gap-3"
                onClick={() => onPick(b)}
              >
                <span className="min-w-0 truncate">
                  {b.number}
                  {b.customerName ? ` — ${b.customerName}` : ""}
                </span>
                <span className="shrink-0">
                  {formatMinorAmount(
                    b.outstandingAmount,
                    b.currency,
                    i18n.language
                  )}
                </span>
              </Button>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {cancelLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
