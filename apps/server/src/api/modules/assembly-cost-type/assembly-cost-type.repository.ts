import { and, asc, count, eq, ilike, isNotNull, ne, sql } from "drizzle-orm"
import { assemblyCostTypes, type DB, type Tx } from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { AssemblyCostTypeRepository } from "./assembly-cost-type.types.js"

export function createAssemblyCostTypeRepository({ db }: { db: DB }): AssemblyCostTypeRepository {
  const ex = (tx?: Tx) => tx ?? db
  return {
    async list(orgId, { includeInactive, kind, search }, tx) {
      return ex(tx)
        .select()
        .from(assemblyCostTypes)
        .where(
          and(
            eq(assemblyCostTypes.orgId, orgId),
            includeInactive ? undefined : eq(assemblyCostTypes.isActive, true),
            kind ? eq(assemblyCostTypes.kind, kind) : undefined,
            search ? ilike(assemblyCostTypes.name, `%${search}%`) : undefined
          )
        )
        .orderBy(asc(assemblyCostTypes.name))
    },
    async findById(orgId, id, tx) {
      const [row] = await ex(tx)
        .select()
        .from(assemblyCostTypes)
        .where(and(eq(assemblyCostTypes.orgId, orgId), eq(assemblyCostTypes.id, id)))
        .limit(1)
      return row ?? null
    },
    async findByName(orgId, name, exceptId, tx) {
      const [row] = await ex(tx)
        .select()
        .from(assemblyCostTypes)
        .where(
          and(
            eq(assemblyCostTypes.orgId, orgId),
            sql`lower(${assemblyCostTypes.name}) = lower(${name})`,
            exceptId ? ne(assemblyCostTypes.id, exceptId) : undefined
          )
        )
        .limit(1)
      return row ?? null
    },
    async countDefaults(orgId, tx) {
      const [r] = await ex(tx)
        .select({ n: count() })
        .from(assemblyCostTypes)
        .where(and(eq(assemblyCostTypes.orgId, orgId), isNotNull(assemblyCostTypes.code)))
      return Number(r?.n ?? 0)
    },
    async insertDefaults(orgId, rows, tx) {
      if (rows.length === 0) return
      // No target: skip on ANY unique conflict, so a custom row with the same name also blocks a re-seed.
      await ex(tx)
        .insert(assemblyCostTypes)
        .values(rows.map((r) => ({ ...r, orgId })))
        .onConflictDoNothing()
    },
    async insert(orgId, values, tx) {
      try {
        const [row] = await ex(tx)
          .insert(assemblyCostTypes)
          .values({ ...values, orgId })
          .returning()
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_assembly_cost_type_org_name")) return { ok: false, reason: "name_taken" }
        throw err
      }
    },
    async update(orgId, id, patch, tx) {
      const [row] = await ex(tx)
        .update(assemblyCostTypes)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(assemblyCostTypes.orgId, orgId), eq(assemblyCostTypes.id, id)))
        .returning()
      return row ?? null
    },
    async deleteById(orgId, id, tx) {
      await ex(tx).delete(assemblyCostTypes).where(and(eq(assemblyCostTypes.orgId, orgId), eq(assemblyCostTypes.id, id)))
    },
  }
}
