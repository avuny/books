import { and, asc, count, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm"
import { assemblyCostTypes, billsOfMaterials, bomCostLines, bomLines, items, units, type DB, type Tx } from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { BillOfMaterialsRepository, BomListFilter, BomWithLines } from "./bill-of-materials.types.js"
import type { BillOfMaterials } from "@avuny/db"

export function createBillOfMaterialsRepository({ db }: { db: DB }): BillOfMaterialsRepository {
  const ex = (tx?: Tx) => tx ?? db

  const loadLines = async (orgId: string, bomId: string, tx?: Tx) => {
    const lines = await ex(tx)
      .select()
      .from(bomLines)
      .where(and(eq(bomLines.orgId, orgId), eq(bomLines.bomId, bomId)))
      .orderBy(asc(bomLines.lineNo))
    const costLines = await ex(tx)
      .select()
      .from(bomCostLines)
      .where(and(eq(bomCostLines.orgId, orgId), eq(bomCostLines.bomId, bomId)))
      .orderBy(asc(bomCostLines.lineNo))
    return { lines, costLines }
  }

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async list(orgId, filter, tx) {
      const where = and(
        eq(billsOfMaterials.orgId, orgId),
        filter.outputItemId ? eq(billsOfMaterials.outputItemId, filter.outputItemId) : undefined,
        filter.active === undefined ? undefined : eq(billsOfMaterials.isActive, filter.active),
        filter.search
          ? or(ilike(billsOfMaterials.code, `%${filter.search}%`), ilike(billsOfMaterials.name, `%${filter.search}%`))
          : undefined
      )
      const [rows, [t]] = await Promise.all([
        ex(tx)
          .select()
          .from(billsOfMaterials)
          .where(where)
          .orderBy(asc(billsOfMaterials.code))
          .offset(filter.offset)
          .limit(filter.limit),
        ex(tx).select({ n: count() }).from(billsOfMaterials).where(where),
      ])
      return { rows, total: Number(t?.n ?? 0) }
    },

    async findById(orgId, id, tx) {
      const [row] = await ex(tx)
        .select()
        .from(billsOfMaterials)
        .where(and(eq(billsOfMaterials.orgId, orgId), eq(billsOfMaterials.id, id)))
        .limit(1)
      return row ?? null
    },

    async findByIdWithLines(orgId, id, tx): Promise<BomWithLines | null> {
      const bom = await this.findById(orgId, id, tx)
      if (!bom) return null
      const { lines, costLines } = await loadLines(orgId, id, tx)
      return { bom, lines, costLines }
    },

    async findByCode(orgId, code, exceptId, tx) {
      const [row] = await ex(tx)
        .select()
        .from(billsOfMaterials)
        .where(
          and(
            eq(billsOfMaterials.orgId, orgId),
            sql`lower(${billsOfMaterials.code}) = lower(${code})`,
            exceptId ? ne(billsOfMaterials.id, exceptId) : undefined
          )
        )
        .limit(1)
      return row ?? null
    },

    async itemNames(orgId, itemIds, tx) {
      if (itemIds.length === 0) return new Map()
      const rows = await ex(tx)
        .select({ id: items.id, name: items.name })
        .from(items)
        .where(and(eq(items.orgId, orgId), inArray(items.id, [...new Set(itemIds)])))
      return new Map(rows.map((r) => [r.id, r.name]))
    },

    async unitSymbols(orgId, unitIds, tx) {
      if (unitIds.length === 0) return new Map()
      // Units can be system rows (org_id null) or organization rows.
      const rows = await ex(tx)
        .select({ id: units.id, symbol: units.symbol })
        .from(units)
        .where(and(or(eq(units.orgId, orgId), isNull(units.orgId)), inArray(units.id, [...new Set(unitIds)])))
      return new Map(rows.map((r) => [r.id, r.symbol]))
    },

    async costTypeNames(orgId, costTypeIds, tx) {
      if (costTypeIds.length === 0) return new Map()
      const rows = await ex(tx)
        .select({ id: assemblyCostTypes.id, name: assemblyCostTypes.name })
        .from(assemblyCostTypes)
        .where(and(eq(assemblyCostTypes.orgId, orgId), inArray(assemblyCostTypes.id, [...new Set(costTypeIds)])))
      return new Map(rows.map((r) => [r.id, r.name]))
    },

    async lineCounts(orgId, bomIds, tx) {
      if (bomIds.length === 0) return new Map()
      const rows = await ex(tx)
        .select({ bomId: bomLines.bomId, n: count() })
        .from(bomLines)
        .where(and(eq(bomLines.orgId, orgId), inArray(bomLines.bomId, [...new Set(bomIds)])))
        .groupBy(bomLines.bomId)
      return new Map(rows.map((r) => [r.bomId, Number(r.n)]))
    },

    async activeComponentsMap(orgId, tx) {
      const rows = await ex(tx)
        .select({ outputItemId: billsOfMaterials.outputItemId, itemId: bomLines.itemId })
        .from(bomLines)
        .innerJoin(
          billsOfMaterials,
          and(eq(bomLines.orgId, billsOfMaterials.orgId), eq(bomLines.bomId, billsOfMaterials.id))
        )
        .where(and(eq(bomLines.orgId, orgId), eq(billsOfMaterials.isActive, true)))
      const map = new Map<string, string[]>()
      for (const r of rows) {
        const list = map.get(r.outputItemId) ?? []
        if (!list.includes(r.itemId)) list.push(r.itemId)
        map.set(r.outputItemId, list)
      }
      return map
    },

    async listForOutputItem(orgId, itemId, tx) {
      return ex(tx)
        .select()
        .from(billsOfMaterials)
        .where(and(eq(billsOfMaterials.orgId, orgId), eq(billsOfMaterials.outputItemId, itemId)))
        .orderBy(asc(billsOfMaterials.code))
    },

    async listUsingItem(orgId, itemId, tx) {
      const rows = await ex(tx)
        .select({ bom: billsOfMaterials })
        .from(bomLines)
        .innerJoin(
          billsOfMaterials,
          and(eq(bomLines.orgId, billsOfMaterials.orgId), eq(bomLines.bomId, billsOfMaterials.id))
        )
        .where(and(eq(bomLines.orgId, orgId), eq(bomLines.itemId, itemId)))
        .orderBy(asc(billsOfMaterials.code))
      return rows.map((r) => r.bom)
    },

    async hasActiveBomWithOutput(orgId, itemId, tx) {
      const [row] = await ex(tx)
        .select({ id: billsOfMaterials.id })
        .from(billsOfMaterials)
        .where(
          and(eq(billsOfMaterials.orgId, orgId), eq(billsOfMaterials.outputItemId, itemId), eq(billsOfMaterials.isActive, true))
        )
        .limit(1)
      return !!row
    },

    async findActiveDefault(orgId, outputItemId, tx) {
      const [row] = await ex(tx)
        .select()
        .from(billsOfMaterials)
        .where(
          and(
            eq(billsOfMaterials.orgId, orgId),
            eq(billsOfMaterials.outputItemId, outputItemId),
            eq(billsOfMaterials.isDefault, true),
            eq(billsOfMaterials.isActive, true)
          )
        )
        .limit(1)
      return row ?? null
    },

    async countActiveForOutputItem(orgId, outputItemId, exceptId, tx) {
      const [r] = await ex(tx)
        .select({ n: count() })
        .from(billsOfMaterials)
        .where(
          and(
            eq(billsOfMaterials.orgId, orgId),
            eq(billsOfMaterials.outputItemId, outputItemId),
            eq(billsOfMaterials.isActive, true),
            exceptId ? ne(billsOfMaterials.id, exceptId) : undefined
          )
        )
      return Number(r?.n ?? 0)
    },

    async insert(orgId, header, lines, costLines, tx) {
      try {
        const [row] = await tx
          .insert(billsOfMaterials)
          .values({ ...header, orgId })
          .returning()
        if (lines.length > 0)
          await tx.insert(bomLines).values(lines.map((l) => ({ ...l, orgId, bomId: row!.id })))
        if (costLines.length > 0)
          await tx.insert(bomCostLines).values(costLines.map((l) => ({ ...l, orgId, bomId: row!.id })))
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_bom_org_code")) return { ok: false, reason: "code_taken" }
        throw err
      }
    },

    async updateHeader(orgId, id, patch, tx) {
      try {
        const [row] = await ex(tx)
          .update(billsOfMaterials)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(billsOfMaterials.orgId, orgId), eq(billsOfMaterials.id, id)))
          .returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        if (isUniqueViolation(err, "ux_bom_org_code")) return { ok: false, reason: "code_taken" }
        throw err
      }
    },

    async replaceLines(orgId, bomId, lines, costLines, tx) {
      if (lines !== undefined) {
        await tx.delete(bomLines).where(and(eq(bomLines.orgId, orgId), eq(bomLines.bomId, bomId)))
        if (lines.length > 0) await tx.insert(bomLines).values(lines.map((l) => ({ ...l, orgId, bomId })))
      }
      if (costLines !== undefined) {
        await tx.delete(bomCostLines).where(and(eq(bomCostLines.orgId, orgId), eq(bomCostLines.bomId, bomId)))
        if (costLines.length > 0) await tx.insert(bomCostLines).values(costLines.map((l) => ({ ...l, orgId, bomId })))
      }
    },

    async clearDefault(orgId, outputItemId, exceptId: string | undefined, tx) {
      await tx
        .update(billsOfMaterials)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(
          and(
            eq(billsOfMaterials.orgId, orgId),
            eq(billsOfMaterials.outputItemId, outputItemId),
            eq(billsOfMaterials.isDefault, true),
            exceptId ? ne(billsOfMaterials.id, exceptId) : undefined
          )
        )
    },

    async deleteById(orgId, id, tx) {
      await ex(tx).delete(bomCostLines).where(and(eq(bomCostLines.orgId, orgId), eq(bomCostLines.bomId, id)))
      await ex(tx).delete(bomLines).where(and(eq(bomLines.orgId, orgId), eq(bomLines.bomId, id)))
      await ex(tx).delete(billsOfMaterials).where(and(eq(billsOfMaterials.orgId, orgId), eq(billsOfMaterials.id, id)))
    },
  }
}
