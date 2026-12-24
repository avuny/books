import type { CustomerStatementResponse } from "@avuny/contracts"

/** The element the print stylesheet keeps; everything else on the page is hidden. */
export const CUSTOMER_STATEMENT_DOCUMENT_ID = "customer-statement-document"

/**
 * Print CSS, the same shape the invoice, credit-note and order documents use. The document inherits the
 * page direction, so Arabic prints right to left, and the app root is dropped in print because a hidden
 * shell is still laid out and would push a blank sheet after the document.
 */
export const CUSTOMER_STATEMENT_DOCUMENT_PRINT_CSS = `
@page { size: A4; margin: 12mm; }
@media print {
  body * { visibility: hidden !important; }
  #${CUSTOMER_STATEMENT_DOCUMENT_ID}, #${CUSTOMER_STATEMENT_DOCUMENT_ID} * { visibility: visible !important; }
  #${CUSTOMER_STATEMENT_DOCUMENT_ID} { position: absolute; inset-inline-start: 0; top: 0; width: 100%; max-width: 100%; margin: 0; padding: 0; color: #000; background: #fff; box-shadow: none; border: 0; }
  #root { display: none !important; }
}
`

/**
 * The statement has no totals block to compute: the server orders the lines and carries the running
 * balance on each one, and the response already states the opening and closing balances. The document
 * prints those untouched — a second arithmetic path here is how paper and screen start to disagree.
 */
export function statementDocumentLines(
  statement: Pick<CustomerStatementResponse, "lines">
) {
  return statement.lines
}

/**
 * A range with no activity still has an opening balance, so it still prints: a statement whose closing
 * balance equals its opening one is a real answer to "what does this customer owe", and refusing to
 * print one turns a fact into a blank screen.
 */
export function statementHasActivity(
  statement: Pick<CustomerStatementResponse, "lines">
) {
  return statement.lines.length > 0
}

/** The copy key for a line's kind. The document never prints the raw enum. */
export function statementLineKindKey(
  kind: "INVOICE" | "PAYMENT" | "CREDIT_NOTE"
) {
  return `ui.statement.kind.${kind}` as const
}
