import type { DB } from "@avuny/db"
import {
  resolveDocumentTax,
  type DocumentTaxResolution,
} from "../tax/document-tax.js"

/**
 * A quick sale's tax answer. The classification step is shared with every other sales document
 * (`resolveDocumentTax`), and a sale is classified as a sales invoice because that is the document it
 * prints. Kept as a named wrapper so the POS path reads as the POS path at its call site.
 */
export type PosTaxResolution = DocumentTaxResolution

export function resolvePosTax(
  db: DB,
  orgId: string,
  taxDate: string
): Promise<PosTaxResolution> {
  return resolveDocumentTax(db, orgId, taxDate, "SALES_INVOICE")
}
