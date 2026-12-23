import type { CustomerPaymentDto, SalesInvoiceDto } from "@avuny/contracts"

/** The element the print stylesheet keeps; everything else on the page is hidden. */
export const SALES_RECEIPT_DOCUMENT_ID = "sales-receipt-document"

/**
 * Print CSS, the same shape the invoice, credit-note, order and statement documents use: A4, only the
 * document survives the print, and the app root is dropped because a hidden shell is still laid out and
 * would push a blank sheet after the document. The document inherits the page direction, so Arabic
 * prints right to left without a second layout.
 */
export const SALES_RECEIPT_DOCUMENT_PRINT_CSS = `
@page { size: A4; margin: 12mm; }
@media print {
  body * { visibility: hidden !important; }
  #${SALES_RECEIPT_DOCUMENT_ID}, #${SALES_RECEIPT_DOCUMENT_ID} * { visibility: visible !important; }
  #${SALES_RECEIPT_DOCUMENT_ID} { position: absolute; inset-inline-start: 0; top: 0; width: 100%; max-width: 100%; margin: 0; padding: 0; color: #000; background: #fff; box-shadow: none; border: 0; }
  #root { display: none !important; }
}
`

/** A sales receipt is one invoice and the payment that settled it; the API returns exactly this pair. */
export type SalesReceiptDocumentInput = {
  invoice: SalesInvoiceDto
  payment: CustomerPaymentDto
}

/**
 * The amount this receipt settles on this invoice: the payment's allocation to it.
 *
 * A payment may be allocated across several invoices, so the receipt prints the amount applied to the
 * invoice in hand. Printing the payment's own total would overstate what this invoice received, which
 * is the figure the customer checks the receipt against.
 *
 * Null when the payment carries no allocation to this invoice. The caller must then print nothing
 * rather than a zero, because a zero reads as "nothing was paid" while the truth is "this payment has
 * nothing to do with this invoice".
 */
export function receiptAllocationAmount({
  invoice,
  payment,
}: SalesReceiptDocumentInput): string | null {
  return (
    payment.allocations.find(
      (allocation) => allocation.salesInvoiceId === invoice.id
    )?.amount ?? null
  )
}

/**
 * What the invoice still owes after this receipt, as the server returned it. The receipt service
 * reloads the invoice after posting the payment, so this figure already includes the receipt; it is
 * passed through and never recomputed here, because a second arithmetic path is how paper and screen
 * start to disagree.
 */
export function receiptOutstandingAfter({
  invoice,
}: SalesReceiptDocumentInput): string {
  return invoice.outstandingAmount
}

/** Whether the receipt leaves the invoice settled. Reads the server's outstanding amount only. */
export function receiptSettlesInvoice(
  input: SalesReceiptDocumentInput
): boolean {
  return BigInt(receiptOutstandingAfter(input) || "0") === 0n
}

/**
 * The copy key for a payment method. The document never prints the raw enum, and the receipt reads its
 * own namespace rather than borrowing the customer-payment labels, so the same method reads the same
 * way on a document as it does in the dialog that created it.
 */
export function receiptMethodKey(method: CustomerPaymentDto["method"]) {
  return `ui.receipt.${method}` as const
}
