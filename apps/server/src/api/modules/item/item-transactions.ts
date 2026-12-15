import { and, eq, inArray, sql } from "drizzle-orm"
import {
  assemblyOrderComponents,
  assemblyOrderConsumptions,
  assemblyOrderOutputs,
  batches,
  billsOfMaterials,
  bomLines,
  inventoryAdjustmentLines,
  inventoryTransferLines,
  purchaseOrderLines,
  purchaseReceiptLines,
  purchaseReturnLines,
  purchaseShipmentLines,
  salesDeliveryLines,
  salesInvoiceLines,
  salesOrderLines,
  stockMovementLines,
  supplierCreditNoteLines,
  vendorBillLines,
  type Tx,
} from "@avuny/db"
import { db } from "../../db.js"

/** `batches` under a local name, so the count above can tell it apart from the document tables. */
const batchesTable = batches

type ItemColumn = { itemId: any; orgId: any }

/**
 * Every table that holds a row for an item. Presence of ANY row, in ANY status (draft, open,
 * cancelled included), counts as a transaction (rule R-C of the item units series):
 *  - posted stock movements (opening stock is a movement) and transfers / adjustments;
 *  - sales and purchasing document lines;
 *  - assembly orders (components, outputs, consumptions);
 *  - batches;
 *  - bill of materials lines and BOM outputs.
 */
const ITEM_TRANSACTION_TABLES: ItemColumn[] = [
  stockMovementLines,
  inventoryTransferLines,
  inventoryAdjustmentLines,
  salesOrderLines,
  salesDeliveryLines,
  salesInvoiceLines,
  purchaseOrderLines,
  purchaseShipmentLines,
  purchaseReceiptLines,
  purchaseReturnLines,
  vendorBillLines,
  supplierCreditNoteLines,
  assemblyOrderComponents,
  assemblyOrderOutputs,
  assemblyOrderConsumptions,
  batches,
  bomLines,
] as unknown as ItemColumn[]

/** True when the item appears in any transaction row. One short query per table, stops at the first hit. */
export async function itemHasAnyTransaction(orgId: string, itemId: string, tx?: Tx): Promise<boolean> {
  return itemsHaveAnyTransaction(orgId, [itemId], tx)
}

/**
 * Batch form (#1294): true when ANY of the items appears in any transaction row. One short
 * query per table over the whole id set, stops at the first hit; no query at all for no items.
 */
export async function itemsHaveAnyTransaction(
  orgId: string,
  itemIds: readonly string[],
  tx?: Tx
): Promise<boolean> {
  if (itemIds.length === 0) return false
  const executor = tx ?? db
  for (const table of ITEM_TRANSACTION_TABLES) {
    const [found] = await executor
      .select({ one: sql<number>`1` })
      .from(table as never)
      .where(and(eq(table.orgId, orgId), inArray(table.itemId, [...itemIds])))
      .limit(1)
    if (found) return true
  }
  const [asOutput] = await executor
    .select({ one: sql<number>`1` })
    .from(billsOfMaterials)
    .where(and(eq(billsOfMaterials.orgId, orgId), inArray(billsOfMaterials.outputItemId, [...itemIds])))
    .limit(1)
  return !!asOutput
}

/**
 * How many transaction rows the item has, split the way a unit migration cares about them: the
 * batches the item holds, and everything else (document lines in any status, posted movements,
 * adjustments, transfers, assembly rows, BOM lines). One count per table; a preview is allowed to
 * cost more than the yes/no check above.
 */
export async function countItemTransactionRows(
  orgId: string,
  itemId: string,
  tx?: Tx
): Promise<{ batches: number; transactionRows: number }> {
  const executor = tx ?? db
  let batches = 0
  let transactionRows = 0
  for (const table of ITEM_TRANSACTION_TABLES) {
    const [row] = await executor
      .select({ count: sql<number>`count(*)::int` })
      .from(table as never)
      .where(and(eq(table.orgId, orgId), eq(table.itemId, itemId)))
    const count = (row as { count?: number } | undefined)?.count ?? 0
    if (table === (batchesTable as unknown as ItemColumn)) batches += count
    else transactionRows += count
  }
  return { batches, transactionRows }
}
