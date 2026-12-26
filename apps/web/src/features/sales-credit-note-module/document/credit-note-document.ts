import type { SalesCreditNoteDto } from "@avuny/contracts"

/**
 * The element the print stylesheet keeps; everything else on the page is hidden. One id, so one
 * document at a time: the list prints from a single row dialog, and rendering two notes at once would
 * make the print rule match both.
 */
export const CREDIT_NOTE_DOCUMENT_ID = "sales-credit-note-document"

/**
 * Print CSS, the same shape the invoice document and the POS receipt use: only the document survives
 * the print, and the screen around it is hidden by visibility rather than display so the page does not
 * reflow mid-print. The document inherits the page direction, so Arabic prints right to left.
 */
export const CREDIT_NOTE_DOCUMENT_PRINT_CSS = `
@page { size: A4; margin: 12mm; }
@media print {
  body * { visibility: hidden !important; }
  #${CREDIT_NOTE_DOCUMENT_ID}, #${CREDIT_NOTE_DOCUMENT_ID} * { visibility: visible !important; }
  #${CREDIT_NOTE_DOCUMENT_ID} { position: absolute; inset-inline-start: 0; top: 0; width: 100%; max-width: 100%; margin: 0; padding: 0; color: #000; background: #fff; box-shadow: none; border: 0; }
  /* Hidden is not gone: the app shell behind the dialog is invisible but still laid out, so a tall
     screen pushes a blank sheet after the document. The dialog renders through a portal on body, so
     dropping the app root leaves the document as the only thing on the page. */
  #root { display: none !important; }
}
`

export type CreditNoteTotalLabel = "net" | "tax" | "withheld" | "total"

export type CreditNoteTotalRow = { label: CreditNoteTotalLabel; amount: string }

type Amounts = Pick<
  SalesCreditNoteDto,
  "netAmount" | "taxAmount" | "withheldAmount" | "total"
>

const isZero = (amount: string) => BigInt(amount || "0") === 0n

/**
 * The amount block in reading order (#1936). Withholding only prints when the note actually reverses
 * some, so a plain credit note does not carry a zero row. Amounts are passed through untouched: no
 * figure is recomputed here, because the document must state what the note states.
 */
export function creditNoteDocumentTotals(note: Amounts): CreditNoteTotalRow[] {
  const rows: CreditNoteTotalRow[] = [
    { label: "net", amount: note.netAmount },
    { label: "tax", amount: note.taxAmount },
  ]
  if (!isZero(note.withheldAmount))
    rows.push({ label: "withheld", amount: note.withheldAmount })
  rows.push({ label: "total", amount: note.total })
  return rows
}
