import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import { inventoryCostLayers, stockMovementLines, stockMovements } from "@avuny/db"
import { ITEM_OPENING_STOCK_SOURCE_TYPE } from "@avuny/contracts"
import type { db as Db } from "../../db.js"
import type { PostedTotals } from "./stock-reconciliation.js"

const CHUNK = 200

/**
 * Read only: what the books posted for opening stock imports. One entry per posting (source id) that exists and
 * has not been reversed: the sum of its movement line quantities (base unit) and of its cost layers' received
 * value (minor units). It reads the movement, line and cost layer tables and changes nothing.
 */
export function createPostedStockReader(db: typeof Db) {
  return async function postedOpeningTotals(orgId: string, sourceIds: readonly string[]): Promise<Map<string, PostedTotals>> {
    const out = new Map<string, PostedTotals>()
    for (let i = 0; i < sourceIds.length; i += CHUNK) {
      const ids = sourceIds.slice(i, i + CHUNK)
      const live = and(
        eq(stockMovements.orgId, orgId),
        eq(stockMovements.sourceType, ITEM_OPENING_STOCK_SOURCE_TYPE),
        inArray(stockMovements.sourceId, ids),
        isNull(stockMovements.reversalOfId),
        sql`not exists (select 1 from stock_movements r where r.org_id = ${stockMovements.orgId} and r.reversal_of_id = ${stockMovements.id})`
      )
      const qty = await db
        .select({ sourceId: stockMovements.sourceId, quantity: sql<string>`coalesce(sum(${stockMovementLines.quantity}), 0)::text` })
        .from(stockMovements)
        .innerJoin(stockMovementLines, and(eq(stockMovementLines.orgId, stockMovements.orgId), eq(stockMovementLines.movementId, stockMovements.id)))
        .where(live)
        .groupBy(stockMovements.sourceId)
      const value = await db
        .select({ sourceId: stockMovements.sourceId, value: sql<string>`coalesce(sum(${inventoryCostLayers.receivedValue}), 0)::text` })
        .from(stockMovements)
        .innerJoin(stockMovementLines, and(eq(stockMovementLines.orgId, stockMovements.orgId), eq(stockMovementLines.movementId, stockMovements.id)))
        .leftJoin(inventoryCostLayers, and(eq(inventoryCostLayers.orgId, stockMovementLines.orgId), eq(inventoryCostLayers.sourceMovementLineId, stockMovementLines.id)))
        .where(live)
        .groupBy(stockMovements.sourceId)
      const values = new Map(value.map((v) => [v.sourceId, BigInt(v.value)]))
      for (const q of qty) {
        if (!q.sourceId) continue
        out.set(q.sourceId, { quantity: q.quantity, valueMinor: values.get(q.sourceId) ?? 0n })
      }
    }
    return out
  }
}
