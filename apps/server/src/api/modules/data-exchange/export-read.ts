import { and, asc, eq, gt } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { accounts, itemCategories, items, parties, partyRoles, paymentTerms, unitConversions, units, warehouses, type DB } from "@avuny/db"

export interface ExportReadOptions {
  /** Keyset cursor: only rows with an id greater than this are returned. */
  afterId?: string
  limit: number
  includeInactive: boolean
}

/** One page of an entity's rows in id order, as plain objects keyed by descriptor target keys. */
export type ExportReader = (entity: string, orgId: string, o: ExportReadOptions) => Promise<Record<string, unknown>[]>

/**
 * Read-only keyset reader. Every query filters by org_id (AC7); rows owned by the system (no org)
 * are not exported. Pages are fetched by `id > :last order by id limit :n`, never by offset.
 */
export function createExportReader(db: DB): ExportReader {
  return async function readPage(entity, orgId, o) {
    const page = <T extends { orgId: unknown; id: unknown; isActive: unknown }>(table: T) => {
      const t = table as unknown as { orgId: never; id: never; isActive: never }
      return and(
        eq(t.orgId, orgId as never),
        o.afterId ? gt(t.id, o.afterId as never) : undefined,
        o.includeInactive ? undefined : eq(t.isActive, true as never)
      )
    }
    switch (entity) {
      case "unit":
        return db.select().from(units).where(page(units)).orderBy(asc(units.id)).limit(o.limit)
      case "unit_conversion": {
        // Conversions travel by unit symbol, not by uuid: a person reading the file needs to see
        // "kg -> g", and the same symbol resolves back to the unit on the way in (#571).
        const fromUnit = alias(units, "from_unit")
        const toUnit = alias(units, "to_unit")
        return db
          .select({
            id: unitConversions.id,
            fromUnit: fromUnit.symbol,
            toUnit: toUnit.symbol,
            factor: unitConversions.factor,
            isActive: unitConversions.isActive,
          })
          .from(unitConversions)
          .innerJoin(fromUnit, and(eq(fromUnit.orgId, unitConversions.orgId), eq(fromUnit.id, unitConversions.fromUnitId)))
          .innerJoin(toUnit, and(eq(toUnit.orgId, unitConversions.orgId), eq(toUnit.id, unitConversions.toUnitId)))
          .where(
            and(
              eq(unitConversions.orgId, orgId),
              o.afterId ? gt(unitConversions.id, o.afterId) : undefined,
              o.includeInactive ? undefined : eq(unitConversions.isActive, true)
            )
          )
          .orderBy(asc(unitConversions.id))
          .limit(o.limit)
      }
      case "item_category":
        return db.select().from(itemCategories).where(page(itemCategories)).orderBy(asc(itemCategories.id)).limit(o.limit)
      case "payment_term":
        return db.select().from(paymentTerms).where(page(paymentTerms)).orderBy(asc(paymentTerms.id)).limit(o.limit)
      case "accounting":
        return db.select().from(accounts).where(page(accounts)).orderBy(asc(accounts.id)).limit(o.limit)
      case "warehouse":
        return db.select().from(warehouses).where(page(warehouses)).orderBy(asc(warehouses.id)).limit(o.limit)
      case "item":
        return db.select().from(items).where(page(items)).orderBy(asc(items.id)).limit(o.limit)
      case "customer":
      case "vendor":
        return db
          .select({ id: parties.id, partyType: parties.partyType, displayName: parties.displayName, legalName: parties.legalName, taxNumber: parties.taxNumber, website: parties.website, notes: parties.notes })
          .from(parties)
          .innerJoin(partyRoles, and(eq(partyRoles.orgId, parties.orgId), eq(partyRoles.partyId, parties.id)))
          .where(
            and(
              eq(parties.orgId, orgId),
              eq(partyRoles.role, entity === "customer" ? "CUSTOMER" : "VENDOR"),
              o.afterId ? gt(parties.id, o.afterId) : undefined,
              o.includeInactive ? undefined : eq(partyRoles.isActive, true)
            )
          )
          .orderBy(asc(parties.id))
          .limit(o.limit)
      default:
        return []
    }
  }
}
