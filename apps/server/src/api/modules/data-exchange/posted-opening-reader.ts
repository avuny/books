import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import {
  accountMappings,
  inventoryCostLayers,
  journalEntries,
  journalEntryLines,
  stockMovementLines,
  stockMovements,
  warehouseLocations,
} from "@avuny/db"
import { ITEM_OPENING_STOCK_SOURCE_TYPE } from "@avuny/contracts"
import type { db as Db } from "../../db.js"
import type { PostedJournal, PostedOpening, PostedStockLine } from "./opening-stock-verify.js"

const CHUNK = 200

/**
 * Read only: what the books posted for opening stock imports, per posting (source id): the stock lines (item,
 * location, warehouse, base quantity, cost layer value) and the journal entry with its debit and credit totals.
 * A reversed stock movement counts as not posted. A reversed journal entry is returned with status REVERSED so
 * the verification can flag it. Nothing here writes.
 */
export function createPostedOpeningReader(db: typeof Db) {
  return async function postedOpening(orgId: string, sourceIds: readonly string[]): Promise<Map<string, PostedOpening>> {
    const out = new Map<string, PostedOpening>()
    if (sourceIds.length === 0) return out

    const mappings = await db
      .select({ key: accountMappings.mappingKey, accountId: accountMappings.accountId })
      .from(accountMappings)
      .where(and(eq(accountMappings.orgId, orgId), inArray(accountMappings.mappingKey, ["INVENTORY_ASSET", "OPENING_BALANCE_EQUITY"])))
    const inventoryAccount = mappings.find((m) => m.key === "INVENTORY_ASSET")?.accountId ?? null
    const equityAccount = mappings.find((m) => m.key === "OPENING_BALANCE_EQUITY")?.accountId ?? null

    for (let i = 0; i < sourceIds.length; i += CHUNK) {
      const ids = sourceIds.slice(i, i + CHUNK)
      const live = and(
        eq(stockMovements.orgId, orgId),
        eq(stockMovements.sourceType, ITEM_OPENING_STOCK_SOURCE_TYPE),
        inArray(stockMovements.sourceId, ids),
        isNull(stockMovements.reversalOfId),
        sql`not exists (select 1 from stock_movements r where r.org_id = ${stockMovements.orgId} and r.reversal_of_id = ${stockMovements.id})`
      )
      const stock = await db
        .select({
          sourceId: stockMovements.sourceId,
          itemId: stockMovementLines.itemId,
          locationId: stockMovementLines.toLocationId,
          warehouseId: warehouseLocations.warehouseId,
          quantity: sql<string>`${stockMovementLines.quantity}::text`,
          value: sql<string>`coalesce(sum(${inventoryCostLayers.receivedValue}), 0)::text`,
        })
        .from(stockMovements)
        .innerJoin(stockMovementLines, and(eq(stockMovementLines.orgId, stockMovements.orgId), eq(stockMovementLines.movementId, stockMovements.id)))
        .leftJoin(inventoryCostLayers, and(eq(inventoryCostLayers.orgId, stockMovementLines.orgId), eq(inventoryCostLayers.sourceMovementLineId, stockMovementLines.id)))
        .leftJoin(warehouseLocations, and(eq(warehouseLocations.orgId, stockMovementLines.orgId), eq(warehouseLocations.id, stockMovementLines.toLocationId)))
        .where(live)
        .groupBy(stockMovements.sourceId, stockMovementLines.id, stockMovementLines.itemId, stockMovementLines.toLocationId, warehouseLocations.warehouseId, stockMovementLines.quantity)
      for (const s of stock) {
        if (!s.sourceId) continue
        const entry = out.get(s.sourceId) ?? { stock: { lines: [] }, journal: null }
        const line: PostedStockLine = {
          itemId: s.itemId,
          locationId: s.locationId,
          warehouseId: s.warehouseId ?? null,
          quantity: s.quantity,
          valueMinor: BigInt(s.value),
        }
        entry.stock!.lines.push(line)
        out.set(s.sourceId, entry)
      }

      const journals = await db
        .select({
          sourceId: journalEntries.sourceId,
          status: journalEntries.status,
          totalDebit: sql<string>`coalesce(sum(${journalEntryLines.debit}), 0)::text`,
          totalCredit: sql<string>`coalesce(sum(${journalEntryLines.credit}), 0)::text`,
          inventoryDebit: sql<string>`coalesce(sum(case when ${journalEntryLines.accountId} = ${inventoryAccount} then ${journalEntryLines.debit} else 0 end), 0)::text`,
          equityCredit: sql<string>`coalesce(sum(case when ${journalEntryLines.accountId} = ${equityAccount} then ${journalEntryLines.credit} else 0 end), 0)::text`,
        })
        .from(journalEntries)
        .leftJoin(journalEntryLines, and(eq(journalEntryLines.orgId, journalEntries.orgId), eq(journalEntryLines.journalEntryId, journalEntries.id)))
        .where(and(eq(journalEntries.orgId, orgId), eq(journalEntries.sourceType, ITEM_OPENING_STOCK_SOURCE_TYPE), inArray(journalEntries.sourceId, ids)))
        .groupBy(journalEntries.sourceId, journalEntries.status)
      for (const j of journals) {
        if (!j.sourceId) continue
        const entry = out.get(j.sourceId) ?? { stock: null, journal: null }
        const journal: PostedJournal = {
          status: j.status,
          totalDebit: BigInt(j.totalDebit),
          totalCredit: BigInt(j.totalCredit),
          inventoryDebit: inventoryAccount ? BigInt(j.inventoryDebit) : null,
          equityCredit: equityAccount ? BigInt(j.equityCredit) : null,
        }
        entry.journal = journal
        out.set(j.sourceId, entry)
      }
    }
    return out
  }
}
