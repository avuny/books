import { and, eq, isNull, or } from "drizzle-orm"
import { accounts, itemCategories, items, parties, partyRoles, paymentTerms, units, warehouses, type DB } from "@avuny/db"

import { AMBIGUOUS_MATCH } from "./match-keys.js"

const low = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v == null ? "" : String(v).toLowerCase())

/**
 * Read-only lookup of the natural keys that exist in an organization, in the same format as
 * `descriptor.keyOf`. Read only: writes always go through the module services.
 */
export function createExistingKeys(db: DB) {
  const matchIds = createMatchIds(db)
  return async function existingKeys(entity: string, orgId: string): Promise<ReadonlySet<string>> {
    switch (entity) {
      case "item":
      case "customer":
      case "vendor":
        return new Set((await matchIds(entity, orgId))?.keys() ?? [])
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

/** Entities with several match keys: every key of every record, mapped to the record id. */
export function createMatchIds(db: DB) {
  return async function matchIds(entity: string, orgId: string): Promise<ReadonlyMap<string, string> | null> {
    if (entity === "customer" || entity === "vendor") {
      const role = entity === "customer" ? "CUSTOMER" : "VENDOR"
      const rows = await db
        .select({ id: parties.id, name: parties.displayName, tax: parties.taxNumber })
        .from(parties)
        .innerJoin(partyRoles, and(eq(partyRoles.orgId, parties.orgId), eq(partyRoles.partyId, parties.id)))
        .where(and(eq(parties.orgId, orgId), eq(partyRoles.role, role)))
      const map = new Map<string, string>()
      const put = (k: string, id: string) => map.set(k, map.has(k) && map.get(k) !== id ? AMBIGUOUS_MATCH : id)
      for (const r of rows) {
        put(`name:${low(r.name)}`, r.id)
        if (r.tax) put(`tax:${low(r.tax)}`, r.id)
      }
      return map
    }
    if (entity === "unit") {
      // Org units and system units (an update row for a system unit is found here and then refused
      // by the unit service, which owns the system-record rule). Symbols stay case-sensitive
      // ("mL" vs "ml"); names compare case-insensitively.
      const rows = await db.select({ id: units.id, name: units.name, symbol: units.symbol }).from(units).where(or(isNull(units.orgId), eq(units.orgId, orgId)))
      const map = new Map<string, string>()
      const put = (k: string, id: string) => map.set(k, map.has(k) && map.get(k) !== id ? AMBIGUOUS_MATCH : id)
      for (const r of rows) {
        put(`symbol:${r.symbol.trim()}`, r.id)
        put(`name:${low(r.name)}`, r.id)
      }
      return map
    }
    if (entity !== "item") return null
    const rows = await db.select({ id: items.id, name: items.name, sku: items.sku, barcode: items.barcode }).from(items).where(eq(items.orgId, orgId))
    const map = new Map<string, string>()
    for (const r of rows) {
      map.set(`name:${low(r.name)}`, r.id)
      if (r.sku) map.set(`sku:${low(r.sku)}`, r.id)
      if (r.barcode) map.set(`barcode:${r.barcode.trim()}`, r.id)
    }
    return map
  }
}
