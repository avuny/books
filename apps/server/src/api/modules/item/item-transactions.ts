import { and, eq, sql } from "drizzle-orm"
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
  const executor = tx ?? db
  for (const table of ITEM_TRANSACTION_TABLES) {
    const [found] = await executor
      .select({ one: sql<number>`1` })
      .from(table as never)
      .where(and(eq(table.orgId, orgId), eq(table.itemId, itemId)))
      .limit(1)
    if (found) return true
  }
  const [asOutput] = await executor
    .select({ one: sql<number>`1` })
    .from(billsOfMaterials)
    .where(and(eq(billsOfMaterials.orgId, orgId), eq(billsOfMaterials.outputItemId, itemId)))
    .limit(1)
  return !!asOutput
}
