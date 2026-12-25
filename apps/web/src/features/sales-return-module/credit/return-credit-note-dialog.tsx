import { useState } from "react"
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
import { InvoiceCreditNoteDialog } from "../../sales-credit-note-module/dialog"
import type { SalesInvoiceDto } from "../../sales-invoice-module/types"
import { invoicesForReturn } from "./return-credit-note"

type Props = {
  orgId: string
  salesReturn: {
    id: string
    /** Null only before the return is numbered; the action is offered on posted returns. */
    number: string | null
    salesDeliveryId: string
    currency: string
  }
  invoices: readonly SalesInvoiceDto[]
  onClose: () => void
}

/**
 * Issues the credit note for one posted sales return (#2167).
 *
 * It exists because the note-to-return link was reachable only by calling the API by hand: the
 * dialog that creates a note never sent `salesReturnId`, so no note made in the product carried
 * the return and the reversal block that link drives (#967) could never fire.
 *
 * Three outcomes, and the middle one is the point of the resolution helper: no invoice to credit
 * (say so and stop), one invoice (open the note dialog on it), several (offer them, never guess).
 */
export function ReturnCreditNoteDialog({ orgId, salesReturn, invoices, onClose }: Props) {
  const { t, i18n } = useTranslation("sales-return")
  const [picked, setPicked] = useState<SalesInvoiceDto | null>(null)
  const matches = invoicesForReturn(salesReturn, invoices)

  if (picked) {
    return (
      <InvoiceCreditNoteDialog
        orgId={orgId}
        invoice={picked}
        salesReturnId={salesReturn.id}
        onClose={onClose}
      />
    )
  }

  if (matches.length === 1) {
    return (
      <InvoiceCreditNoteDialog
        orgId={orgId}
        invoice={matches[0]}
        salesReturnId={salesReturn.id}
        onClose={onClose}
      />
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("ui.creditNote.title", { number: salesReturn.number ?? "" })}</DialogTitle>
          <DialogDescription>
            {matches.length === 0
              ? t("ui.creditNote.none")
              : t("ui.creditNote.pickDescription")}
          </DialogDescription>
        </DialogHeader>
        {matches.length > 0 ? (
          <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
            {matches.map((invoice) => (
              <Button
                key={invoice.id}
                variant="outline"
                className="min-w-0 justify-between gap-3"
                onClick={() => setPicked(invoice)}
              >
                <span className="min-w-0 truncate">
                  {invoice.number}
                  {invoice.customerName ? ` — ${invoice.customerName}` : ""}
                </span>
                <span className="shrink-0">
                  {formatMinorAmount(invoice.outstandingAmount, invoice.currency, i18n.language)}
                </span>
              </Button>
            ))}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("ui.cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
