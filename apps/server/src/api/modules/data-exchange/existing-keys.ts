import { and, eq, isNull, or } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { accounts, itemCategories, items, parties, partyRoles, paymentTerms, unitConversions, units, warehouses, type DB } from "@avuny/db"

import { AMBIGUOUS_MATCH } from "./match-keys.js"
import { UPDATABLE } from "./update-fields.js"

const low = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v == null ? "" : String(v).toLowerCase())

/**
 * Unit conversions keyed two ways: by the pair of unit ids the reference step resolves to, and by the
 * pair of unit symbols a person sees in the file. Both formats are the same rule (#571).
 */
async function conversionRows(db: DB, orgId: string) {
  const fromUnit = alias(units, "from_unit")
  const toUnit = alias(units, "to_unit")
  return db
    .select({
      id: unitConversions.id,
      fromUnitId: unitConversions.fromUnitId,
      toUnitId: unitConversions.toUnitId,
      fromSymbol: fromUnit.symbol,
      toSymbol: toUnit.symbol,
      factor: unitConversions.factor,
      isActive: unitConversions.isActive,
    })
    .from(unitConversions)
    .innerJoin(fromUnit, and(eq(fromUnit.orgId, unitConversions.orgId), eq(fromUnit.id, unitConversions.fromUnitId)))
    .innerJoin(toUnit, and(eq(toUnit.orgId, unitConversions.orgId), eq(toUnit.id, unitConversions.toUnitId)))
    .where(eq(unitConversions.orgId, orgId))
}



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
      case "unit_conversion": {
        const rows = await conversionRows(db, orgId)
        return new Set(rows.flatMap((r) => [`${low(r.fromUnitId)}|${low(r.toUnitId)}`, `${low(r.fromSymbol)}|${low(r.toSymbol)}`]))
      }
      default:
        return new Set()
    }
  }
}

/**
 * The updatable field values of every existing record, keyed by the natural key and every match key
 * (the same formats `createExistingKeys` and `createMatchIds` use). Read-only: the import validation
 * compares the mapped update input against these to count a no-change update as UNCHANGED (AC9),
 * without loading full records or going through the module services. Entities without an update
 * writer return null, and so does a match only an external id resolves (the id is not a key here) -
 * those rows stay UPDATE, which is the behavior they had before.
 */
export function createExistingUpdatableValues(db: DB) {
  return async function existingUpdatableValues(entity: string, orgId: string): Promise<ReadonlyMap<string, Record<string, unknown>> | null> {
    const fields = UPDATABLE[entity]
    if (!fields) return null
    const map = new Map<string, Record<string, unknown>>()
    const pick = (row: Record<string, unknown>): Record<string, unknown> => {
      const v: Record<string, unknown> = {}
      for (const f of fields) v[f] = row[f]
      return v
    }
    switch (entity) {
      case "unit": {
        const rows = await db.select().from(units).where(or(isNull(units.orgId), eq(units.orgId, orgId)))
        for (const r of rows) {
          const v = pick(r as unknown as Record<string, unknown>)
          map.set(`${low(r.symbol)}|${low(r.name)}`, v)
          if (r.symbol.trim() !== "") map.set(`symbol:${r.symbol.trim()}`, v)
          if (r.name.trim() !== "") map.set(`name:${low(r.name)}`, v)
        }
        return map
      }
      case "payment_term": {
        const rows = await db.select().from(paymentTerms).where(eq(paymentTerms.orgId, orgId))
        for (const r of rows) map.set(low(r.name), pick(r as unknown as Record<string, unknown>))
        return map
      }
      case "accounting": {
        const rows = await db.select().from(accounts).where(eq(accounts.orgId, orgId))
        for (const r of rows) map.set(low(r.code), pick(r as unknown as Record<string, unknown>))
        return map
      }
      case "warehouse": {
        const rows = await db.select().from(warehouses).where(eq(warehouses.orgId, orgId))
        for (const r of rows) map.set(low(r.code), pick(r as unknown as Record<string, unknown>))
        return map
      }
      case "item_category": {
        const rows = await db.select().from(itemCategories).where(eq(itemCategories.orgId, orgId))
        for (const r of rows) map.set(`${low(r.parentId)}|${low(r.name)}`, pick(r as unknown as Record<string, unknown>))
        return map
      }
      case "item": {
        const rows = await db.select().from(items).where(eq(items.orgId, orgId))
        for (const r of rows) {
          const v = pick(r as unknown as Record<string, unknown>)
          map.set(`name:${low(r.name)}`, v)
          if (r.sku) map.set(`sku:${low(r.sku)}`, v)
          if (r.barcode) map.set(`barcode:${r.barcode.trim()}`, v)
        }
        return map
      }
      case "unit_conversion": {
        const rows = await conversionRows(db, orgId)
        for (const r of rows) {
          const v = pick(r as unknown as Record<string, unknown>)
          map.set(`${low(r.fromUnitId)}|${low(r.toUnitId)}`, v)
          map.set(`${low(r.fromSymbol)}|${low(r.toSymbol)}`, v)
        }
        return map
      }
      case "customer":
      case "vendor": {
        const role = entity === "customer" ? "CUSTOMER" : "VENDOR"
        const rows = await db
          .select()
          .from(parties)
          .innerJoin(partyRoles, and(eq(partyRoles.orgId, parties.orgId), eq(partyRoles.partyId, parties.id)))
          .where(and(eq(parties.orgId, orgId), eq(partyRoles.role, role)))
        for (const r of rows) {
          const v = pick(r.parties as unknown as Record<string, unknown>)
          map.set(`name:${low(r.parties.displayName)}`, v)
          if (r.parties.taxNumber) map.set(`tax:${low(r.parties.taxNumber)}`, v)
        }
        return map
      }
      default:
        return null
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
      case "unit_conversion": {
        const rows = await conversionRows(db, orgId)
        return (
          rows.find((r) => `${low(r.fromUnitId)}|${low(r.toUnitId)}` === key || `${low(r.fromSymbol)}|${low(r.toSymbol)}` === key)?.id ?? null
        )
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
