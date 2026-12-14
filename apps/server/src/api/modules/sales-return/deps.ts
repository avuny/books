import { and, eq } from "drizzle-orm"
import { db } from "../../db.js"
import { inventoryItemBatches, inventoryItems, stockMovementLines, type Tx } from "@avuny/db"
import { activityLogService } from "../activity-log/index.js"
import { accountingService } from "../accounting/index.js"
import { inventoryCostingService } from "../inventory-costing/index.js"
import { permissionChecker } from "../role/index.js"
import { stockMovementService } from "../stock-movement/index.js"
import { createSalesReturnRepository } from "./sales-return.repository.js"
import { createSalesReturnService, type SalesReturnService } from "./sales-return.service.js"
import type { AccountingPort, CostingPort, SalesReturnRepository, StockMovementPort } from "./sales-return.types.js"

let _repo: SalesReturnRepository | undefined
let _service: SalesReturnService | undefined

/**
 * The stock movement module, unchanged: this module only says what moved and where to. The cost of a return is
 * inherited, so it never asks the movement to cost anything (no `engineCosted`).
 */
const stockMovementPort: StockMovementPort = {
  post: (actorId, orgId, input, tx, opts) => stockMovementService.post(actorId, orgId, input, tx, opts) as never,
  reverse: (actorId, orgId, movementId, input, tx) =>
    stockMovementService.reverse(actorId, orgId, movementId, input, tx) as never,
}

/** The inventory item row the stock movement has just created or updated. */
async function inventoryRow(orgId: string, itemId: string, locationId: string, tx: Tx) {
  const [inv] = await tx
    .select({ id: inventoryItems.id })
    .from(inventoryItems)
    .where(
      and(eq(inventoryItems.orgId, orgId), eq(inventoryItems.itemId, itemId), eq(inventoryItems.locationId, locationId))
    )
    .limit(1)
  return inv?.id ?? null
}

async function batchRow(orgId: string, inventoryItemId: string, batchId: string | null, tx: Tx) {
  if (!batchId) return null
  const [b] = await tx
    .select({ id: inventoryItemBatches.id })
    .from(inventoryItemBatches)
    .where(
      and(
        eq(inventoryItemBatches.orgId, orgId),
        eq(inventoryItemBatches.inventoryItemId, inventoryItemId),
        eq(inventoryItemBatches.batchId, batchId)
      )
    )
    .limit(1)
  return b?.id ?? null
}

/**
 * Costing for returns: a restocked line creates one layer per allocation it gives back, at the value it took,
 * pointing at the layer that value came from (R13, R31). Reversing the return consumes those layers whole
 * against the reversing line, so the trail stays and the layer goes to zero (R28).
 */
const salesReturnCostingPort: CostingPort = {
  async createLayer(input, tx) {
    const [line] = await tx
      .select({ toLocationId: stockMovementLines.toLocationId })
      .from(stockMovementLines)
      .where(eq(stockMovementLines.id, input.movementLineId))
      .limit(1)
    const invId = line ? await inventoryRow(input.orgId, input.itemId, line.toLocationId, tx) : null
    if (!invId) throw new Error("Inventory item row missing after the return movement")
    await inventoryCostingService.createCostLayer(
      {
        orgId: input.orgId,
        inventoryItemId: invId,
        itemId: input.itemId,
        inventoryItemBatchId: await batchRow(input.orgId, invId, input.batchId, tx),
        sourceMovementLineId: input.movementLineId,
        originCostLayerId: input.originCostLayerId,
        receivedQty: input.qty,
        receivedValue: input.valueMinor as never,
        currency: input.currency,
        receivedAt: input.receivedAt,
      },
      tx
    )
  },
  async consumeLayer(input, tx) {
    await inventoryCostingService.recordAllocation(
      {
        orgId: input.orgId,
        outgoingMovementLineId: input.reversalLineId,
        costLayerId: input.costLayerId,
        allocatedQty: input.qty,
        allocatedValue: input.value,
      },
      tx
    )
  },
}

const accountingPort: AccountingPort = {
  postBusinessEvent: (actorId, orgId, event, tx) =>
    accountingService.postBusinessEvent(actorId, orgId, event, tx) as never,
  reverseJournalEntry: (actorId, orgId, id, input, tx) =>
    accountingService.reverseJournalEntry(actorId, orgId, id, input, tx) as never,
}

export function getSalesReturnRepository(): SalesReturnRepository {
  return (_repo ??= createSalesReturnRepository({ db }))
}

export function getSalesReturnService(): SalesReturnService {
  return (_service ??= createSalesReturnService({
    repository: getSalesReturnRepository(),
    stockMovement: stockMovementPort,
    costing: salesReturnCostingPort,
    accounting: accountingPort,
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

export const salesReturnService = new Proxy({} as SalesReturnService, {
  get(_target, prop) {
    return (getSalesReturnService() as any)[prop]
  },
})
