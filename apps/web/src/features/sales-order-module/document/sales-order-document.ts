import type { SalesOrderDto } from "@avuny/contracts"

/**
 * The element the print stylesheet keeps; everything else on the page is hidden. One id, so one
 * document at a time: the detail screen prints from a single dialog, and rendering two orders at once
 * would make the print rule match both.
 */
export const SALES_ORDER_DOCUMENT_ID = "sales-order-document"

/**
 * Print CSS, the same shape the invoice and credit-note documents use: only the document survives the
 * print, and the screen around it is hidden by visibility rather than display so the page does not
 * reflow mid-print. The document inherits the page direction, so Arabic prints right to left.
 */
export const SALES_ORDER_DOCUMENT_PRINT_CSS = `
@page { size: A4; margin: 12mm; }
@media print {
  body * { visibility: hidden !important; }
  #${SALES_ORDER_DOCUMENT_ID}, #${SALES_ORDER_DOCUMENT_ID} * { visibility: visible !important; }
  #${SALES_ORDER_DOCUMENT_ID} { position: absolute; inset-inline-start: 0; top: 0; width: 100%; max-width: 100%; margin: 0; padding: 0; color: #000; background: #fff; box-shadow: none; border: 0; }
  /* Hidden is not gone: the app shell behind the dialog is invisible but still laid out, so a tall
     screen pushes a blank sheet after the document. The dialog renders through a portal on body, so
     dropping the app root leaves the document as the only thing on the page. */
  #root { display: none !important; }
}
`

export type SalesOrderTotalLabel =
  "subtotal" | "discount" | "tax" | "total" | "withheld" | "netDue"

export type SalesOrderTotalRow = { label: SalesOrderTotalLabel; amount: string }

type Amounts = Pick<
  SalesOrderDto,
  | "subtotalAmount"
  | "discountAmount"
  | "taxAmount"
  | "totalAmount"
  | "withheldAmount"
>

const isZero = (amount: string) => BigInt(amount || "0") === 0n

/**
 * The amount block in reading order (#1936), following the rule the invoice document set: a row that
 * carries no information on this order is left out, so a plain order does not print a zero discount,
 * and an order with tax withheld keeps its net due directly under its total.
 *
 * Every figure is the order's own. The one derived row is `netDue`, which the order DTO does not carry:
 * the detail screen computes it as total minus withheld (`sales-order-details.tsx`) and the document
 * does the same subtraction, so paper and screen cannot disagree.
 */
export function salesOrderDocumentTotals(order: Amounts): SalesOrderTotalRow[] {
  const rows: SalesOrderTotalRow[] = [
    { label: "subtotal", amount: order.subtotalAmount },
  ]
  if (!isZero(order.discountAmount))
    rows.push({ label: "discount", amount: order.discountAmount })
  rows.push({ label: "tax", amount: order.taxAmount })
  rows.push({ label: "total", amount: order.totalAmount })
  if (!isZero(order.withheldAmount)) {
    rows.push({ label: "withheld", amount: order.withheldAmount })
    rows.push({
      label: "netDue",
      amount: (
        BigInt(order.totalAmount || "0") - BigInt(order.withheldAmount || "0")
      ).toString(),
    })
  }
  return rows
}

/** What a line prints as its name: the item, the description when there is no item, the id last. */
export function salesOrderDocumentLineLabel(line: {
  itemName?: string | null
  description?: string | null
  itemId: string
}): string {
  return line.itemName?.trim() || line.description?.trim() || line.itemId
}
