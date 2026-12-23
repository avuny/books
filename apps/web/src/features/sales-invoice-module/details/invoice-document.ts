import type { SalesInvoiceDto } from "@avuny/contracts"

/** The element the print stylesheet keeps; everything else on the page is hidden. */
export const INVOICE_DOCUMENT_ID = "sales-invoice-document"

/**
 * Print CSS, the same shape the POS receipt uses: only the document survives the print, and the screen
 * around it is hidden by visibility rather than display so the page does not reflow mid-print. A4 with a
 * margin a printer can honour. The document inherits the page direction, so Arabic prints right to left
 * without a second layout.
 */
export const INVOICE_DOCUMENT_PRINT_CSS = `
@page { size: A4; margin: 12mm; }
@media print {
  body * { visibility: hidden !important; }
  #${INVOICE_DOCUMENT_ID}, #${INVOICE_DOCUMENT_ID} * { visibility: visible !important; }
  #${INVOICE_DOCUMENT_ID} { position: absolute; inset-inline-start: 0; top: 0; width: 100%; max-width: 100%; margin: 0; padding: 0; color: #000; background: #fff; box-shadow: none; border: 0; }
}
`

export type InvoiceDocumentTotalLabel =
  | "subtotal"
  | "discount"
  | "tax"
  | "total"
  | "withheld"
  | "netDue"
  | "credited"
  | "paid"
  | "outstanding"

export type InvoiceDocumentTotalRow = {
  label: InvoiceDocumentTotalLabel
  amount: string
}

type Totals = Pick<
  SalesInvoiceDto,
  | "subtotal"
  | "discountAmount"
  | "taxAmount"
  | "total"
  | "withheldAmount"
  | "netDue"
  | "creditedAmount"
  | "paidAmount"
  | "outstandingAmount"
>

const isZero = (amount: string) => BigInt(amount || "0") === 0n

/**
 * The totals block in reading order (#1617). A row that carries no information on this invoice is left
 * out, so a plain invoice does not print three zero rows, and an invoice with tax withheld keeps its net
 * due directly under its total instead of hiding it. Amounts are passed through untouched: formatting is
 * the caller's, and no figure is recomputed here.
 */
export function invoiceDocumentTotals(
  invoice: Totals
): InvoiceDocumentTotalRow[] {
  const rows: InvoiceDocumentTotalRow[] = [
    { label: "subtotal", amount: invoice.subtotal },
  ]
  if (!isZero(invoice.discountAmount))
    rows.push({ label: "discount", amount: invoice.discountAmount })
  rows.push({ label: "tax", amount: invoice.taxAmount })
  rows.push({ label: "total", amount: invoice.total })
  if (!isZero(invoice.withheldAmount)) {
    rows.push({ label: "withheld", amount: invoice.withheldAmount })
    rows.push({ label: "netDue", amount: invoice.netDue })
  }
  if (!isZero(invoice.creditedAmount))
    rows.push({ label: "credited", amount: invoice.creditedAmount })
  if (!isZero(invoice.paidAmount))
    rows.push({ label: "paid", amount: invoice.paidAmount })
  rows.push({ label: "outstanding", amount: invoice.outstandingAmount })
  return rows
}

/** What a line prints as its name: the item, the description when there is no item, the id last. */
export function invoiceDocumentLineLabel(line: {
  itemName?: string | null
  description?: string | null
  itemId: string
}): string {
  return line.itemName?.trim() || line.description?.trim() || line.itemId
}
