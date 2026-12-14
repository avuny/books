import { and, eq, inArray, isNull, or } from "drizzle-orm"
import { accounts, externalIdentifiers, itemCategories, items, parties, partyRoles, paymentTerms, units, warehouses, warehouseLocations, inventoryAdjustmentReasons, type DB } from "@avuny/db"
import { buildReferenceIndex, type ReferenceIndex } from "./reference-resolve.js"

/**
 * Read-only lookup tables for reference resolution: records of one entity in an organization
 * plus the external identifiers recorded for them. Writes still go through module services.
 */
export function createReferenceIndexes(db: DB) {
  return async function referenceIndex(entity: string, orgId: string): Promise<ReferenceIndex | null> {
    let records: { id: string; key?: string | null; name?: string | null }[]
    switch (entity) {
      case "unit": {
        const rows = await db.select().from(units).where(or(isNull(units.orgId), eq(units.orgId, orgId)))
        records = rows.map((r) => ({ id: r.id, key: r.symbol, name: r.name }))
        break
      }
      case "item_category": {
        const rows = await db.select().from(itemCategories).where(eq(itemCategories.orgId, orgId))
        records = rows.map((r) => ({ id: r.id, name: r.name }))
        break
      }
      case "payment_term": {
        const rows = await db.select().from(paymentTerms).where(eq(paymentTerms.orgId, orgId))
        records = rows.map((r) => ({ id: r.id, name: r.name }))
        break
      }
      case "accounting": {
        const rows = await db.select().from(accounts).where(eq(accounts.orgId, orgId))
        records = rows.map((r) => ({ id: r.id, key: r.code, name: r.name }))
        break
      }
      case "warehouse": {
        const rows = await db.select().from(warehouses).where(eq(warehouses.orgId, orgId))
        records = rows.map((r) => ({ id: r.id, key: r.code, name: r.name }))
        break
      }
      case "warehouse_location": {
        const rows = await db.select().from(warehouseLocations).where(eq(warehouseLocations.orgId, orgId))
        records = rows.map((r) => ({ id: r.id, key: r.code, name: r.name }))
        break
      }
      case "inventory_adjustment_reason": {
        const rows = await db
          .select()
          .from(inventoryAdjustmentReasons)
          .where(and(or(isNull(inventoryAdjustmentReasons.orgId), eq(inventoryAdjustmentReasons.orgId, orgId)), eq(inventoryAdjustmentReasons.isActive, true)))
        records = rows.map((r) => ({ id: r.id, key: r.code, name: r.name }))
        break
      }
      case "item": {
        const rows = await db.select({ id: items.id, sku: items.sku, name: items.name }).from(items).where(eq(items.orgId, orgId))
        records = rows.map((r) => ({ id: r.id, key: r.sku, name: r.name }))
        break
      }
      case "customer":
      case "vendor": {
        const role = entity === "customer" ? "CUSTOMER" : "VENDOR"
        const rows = await db
          .select({ id: parties.id, name: parties.displayName })
          .from(parties)
          .innerJoin(partyRoles, and(eq(partyRoles.orgId, parties.orgId), eq(partyRoles.partyId, parties.id)))
          .where(and(eq(parties.orgId, orgId), eq(partyRoles.role, role)))
        records = rows.map((r) => ({ id: r.id, name: r.name }))
        break
      }
      case "sales_order":
      case "purchase_order":
      case "journal_entry":
      case "inventory_adjustment": {
        // Documents are found by the source number only (their external id), never by name.
        const ext = await db
          .select({ externalId: externalIdentifiers.externalId, internalId: externalIdentifiers.internalId })
          .from(externalIdentifiers)
          .where(and(eq(externalIdentifiers.orgId, orgId), eq(externalIdentifiers.entity, entity)))
        return buildReferenceIndex({ records: [], external: ext })
      }
      default:
        return null
    }
    const ext = records.length
      ? await db
          .select({ externalId: externalIdentifiers.externalId, internalId: externalIdentifiers.internalId })
          .from(externalIdentifiers)
          .where(and(eq(externalIdentifiers.orgId, orgId), eq(externalIdentifiers.entity, entity), inArray(externalIdentifiers.internalId, records.map((r) => r.id))))
      : []
    return buildReferenceIndex({ records, external: ext })
  }
}
