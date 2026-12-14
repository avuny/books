import { aliasedTable, and, asc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"
import {
  unitConversions,
  units,
  type DB,
  type Tx,
  type Unit,
  type UnitConversion,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

export type UnitConversionRecord = {
  conversion: UnitConversion
  fromUnit: Unit
  toUnit: Unit
}
export type InsertConversionResult =
  | { ok: true; row: UnitConversion }
  | { ok: false; reason: "duplicate" }

/** Pure Drizzle access for unit_conversions. */
export function createUnitConversionRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db
  const fromUnits = aliasedTable(units, "from_units")
  const toUnits = aliasedTable(units, "to_units")

  const selectRecords = (tx?: Tx) =>
    exec(tx)
      .select({ conversion: unitConversions, fromUnit: fromUnits, toUnit: toUnits })
      .from(unitConversions)
      .innerJoin(fromUnits, eq(fromUnits.id, unitConversions.fromUnitId))
      .innerJoin(toUnits, eq(toUnits.id, unitConversions.toUnitId))

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async findUnitsByIds(ids: string[], tx?: Tx): Promise<Unit[]> {
      if (!ids.length) return []
      return exec(tx)
        .select()
        .from(units)
        .where(inArray(units.id, ids))
    },

    async list(
      orgId: string,
      f: { search?: string; unitId?: string; isActive?: boolean; page: number; pageSize: number },
      tx?: Tx
    ): Promise<{ rows: UnitConversionRecord[]; total: number }> {
      const conditions: SQL[] = [eq(unitConversions.orgId, orgId)]
      if (f.isActive !== undefined) conditions.push(eq(unitConversions.isActive, f.isActive))
      if (f.unitId)
        conditions.push(
          or(eq(unitConversions.fromUnitId, f.unitId), eq(unitConversions.toUnitId, f.unitId))!
        )
      if (f.search) {
        const like = `%${escapeLike(f.search)}%`
        conditions.push(
          or(
            ilike(fromUnits.name, like),
            ilike(fromUnits.symbol, like),
            ilike(toUnits.name, like),
            ilike(toUnits.symbol, like)
          )!
        )
      }
      const where = and(...conditions)
      const rows = await selectRecords(tx)
        .where(where)
        .orderBy(asc(fromUnits.type), asc(fromUnits.name), asc(toUnits.name), asc(unitConversions.id))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(unitConversions)
        .innerJoin(fromUnits, eq(fromUnits.id, unitConversions.fromUnitId))
        .innerJoin(toUnits, eq(toUnits.id, unitConversions.toUnitId))
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async find(orgId: string, id: string, tx?: Tx): Promise<UnitConversionRecord | null> {
      const [row] = await selectRecords(tx)
        .where(and(eq(unitConversions.orgId, orgId), eq(unitConversions.id, id)))
        .limit(1)
      return row ?? null
    },

    /** Both directions of one unit pair, so the lookup can answer either way. */
    async findPair(
      orgId: string,
      unitA: string,
      unitB: string,
      tx?: Tx
    ): Promise<UnitConversion[]> {
      return exec(tx)
        .select()
        .from(unitConversions)
        .where(
          and(
            eq(unitConversions.orgId, orgId),
            or(
              and(eq(unitConversions.fromUnitId, unitA), eq(unitConversions.toUnitId, unitB)),
              and(eq(unitConversions.fromUnitId, unitB), eq(unitConversions.toUnitId, unitA))
            )
          )
        )
    },

    async insert(
      values: { orgId: string; fromUnitId: string; toUnitId: string; factor: string; isActive: boolean },
      tx?: Tx
    ): Promise<InsertConversionResult> {
      try {
        const [row] = await exec(tx).insert(unitConversions).values(values).returning()
        if (!row) throw new Error("Could not insert the unit conversion")
        return { ok: true, row }
      } catch (err) {
        if (isUniqueViolation(err)) return { ok: false, reason: "duplicate" }
        throw err
      }
    },

    async update(
      orgId: string,
      id: string,
      patch: { factor?: string; isActive?: boolean },
      tx?: Tx
    ): Promise<UnitConversion | null> {
      const [row] = await exec(tx)
        .update(unitConversions)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(unitConversions.orgId, orgId), eq(unitConversions.id, id)))
        .returning()
      return row ?? null
    },

    async delete(orgId: string, id: string, tx?: Tx): Promise<boolean> {
      const rows = await exec(tx)
        .delete(unitConversions)
        .where(and(eq(unitConversions.orgId, orgId), eq(unitConversions.id, id)))
        .returning({ id: unitConversions.id })
      return rows.length > 0
    },
  }
}

export type UnitConversionRepository = ReturnType<typeof createUnitConversionRepository>
