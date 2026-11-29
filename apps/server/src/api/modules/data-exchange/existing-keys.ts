import { and, eq, isNull, or } from "drizzle-orm"
import { accounts, itemCategories, paymentTerms, units, warehouses, type DB } from "@avuny/db"

const low = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v == null ? "" : String(v).toLowerCase())

/**
 * Read-only lookup of the natural keys that exist in an organization, in the same format as
 * `descriptor.keyOf`. Read only: writes always go through the module services.
 */
export function createExistingKeys(db: DB) {
  return async function existingKeys(entity: string, orgId: string): Promise<ReadonlySet<string>> {
    switch (entity) {
      case "unit": {
        const rows = await db.select().from(units).where(or(isNull(units.orgId), eq(units.orgId, orgId)))
        return new Set(rows.map((r) => `${low(r.symbol)}|${low(r.name)}`))
      }
      case "payment_term": {
        const rows = await db.select().from(paymentTerms).where(eq(paymentTerms.orgId, orgId))
        return new Set(rows.map((r) => low(r.name)))
      }
      case "accounting": {
        const rows = await db.select().from(accounts).where(eq(accounts.orgId, orgId))
        return new Set(rows.map((r) => low(r.code)))
      }
      case "warehouse": {
        const rows = await db.select().from(warehouses).where(eq(warehouses.orgId, orgId))
        return new Set(rows.map((r) => low(r.code)))
      }
      case "item_category": {
        const rows = await db.select().from(itemCategories).where(and(eq(itemCategories.orgId, orgId)))
        return new Set(rows.map((r) => `${low(r.parentId)}|${low(r.name)}`))
      }
      default:
        return new Set()
    }
  }
}

/** Id of the existing record behind a natural key (same key format as `descriptor.keyOf`), or null. */
export function createFindExistingId(db: DB) {
  return async function findExistingId(entity: string, orgId: string, key: string): Promise<string | null> {
    switch (entity) {
      case "unit": {
        const rows = await db.select().from(units).where(eq(units.orgId, orgId))
        return rows.find((r) => `${low(r.symbol)}|${low(r.name)}` === key)?.id ?? null
      }
      case "payment_term": {
        const rows = await db.select().from(paymentTerms).where(eq(paymentTerms.orgId, orgId))
        return rows.find((r) => low(r.name) === key)?.id ?? null
      }
      case "accounting": {
        const rows = await db.select().from(accounts).where(eq(accounts.orgId, orgId))
        return rows.find((r) => low(r.code) === key)?.id ?? null
      }
      case "warehouse": {
        const rows = await db.select().from(warehouses).where(eq(warehouses.orgId, orgId))
        return rows.find((r) => low(r.code) === key)?.id ?? null
      }
      case "item_category": {
        const rows = await db.select().from(itemCategories).where(eq(itemCategories.orgId, orgId))
        return rows.find((r) => `${low(r.parentId)}|${low(r.name)}` === key)?.id ?? null
      }
      default:
        return null
    }
  }
}
