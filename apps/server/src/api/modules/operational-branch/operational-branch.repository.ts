import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm"
import {
  operationalBranches,
  type DB,
  type NewOperationalBranch,
  type OperationalBranch,
  type Tx,
} from "@avuny/db"
import type {
  OperationalBranchListFilters,
  OperationalBranchOptionFilters,
  OperationalBranchPatch,
  WriteResult,
} from "./operational-branch.types.js"

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&")

/** Name of the unique/foreign-key constraint behind a Postgres error, searching wrapped causes. */
function constraintOf(err: unknown, sqlState: string): string | null {
  const e = err as { code?: string; constraint?: string; constraint_name?: string; cause?: unknown }
  if (e && e.code === sqlState) return e.constraint ?? e.constraint_name ?? ""
  return e?.cause ? constraintOf(e.cause, sqlState) : null
}

export function createOperationalBranchRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx) => tx ?? db

  return {
    /** Runs `fn` in one database transaction. Services return failure sentinels from it. */
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async insert(
      orgId: string,
      values: Omit<NewOperationalBranch, "orgId" | "id">,
      tx?: Tx
    ): Promise<WriteResult<OperationalBranch>> {
      try {
        const [row] = await exec(tx)
          .insert(operationalBranches)
          .values({ ...values, orgId })
          .returning()
        // `returning()` after a successful insert always yields the row.
        return { ok: true, row: row as OperationalBranch }
      } catch (err) {
        const c = constraintOf(err, "23505")
        if (c === "ux_operational_branch_org_code") return { ok: false, reason: "code_taken" }
        if (c === "ux_operational_branch_org_default") return { ok: false, reason: "default_taken" }
        throw err
      }
    },

    async find(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { forUpdate?: boolean } = {}
    ): Promise<OperationalBranch | null> {
      const q = exec(tx)
        .select()
        .from(operationalBranches)
        .where(and(eq(operationalBranches.orgId, orgId), eq(operationalBranches.id, id)))
        .limit(1)
      const [row] = await (opts.forUpdate ? q.for("update") : q)
      return row ?? null
    },

    async findDefault(orgId: string, tx?: Tx): Promise<OperationalBranch | null> {
      const [row] = await exec(tx)
        .select()
        .from(operationalBranches)
        .where(and(eq(operationalBranches.orgId, orgId), eq(operationalBranches.isDefault, true)))
        .limit(1)
      return row ?? null
    },

    async list(
      orgId: string,
      f: OperationalBranchListFilters,
      tx?: Tx
    ): Promise<{ rows: OperationalBranch[]; total: number }> {
      const conditions: SQL[] = [eq(operationalBranches.orgId, orgId)]
      if (f.status) conditions.push(eq(operationalBranches.status, f.status))
      if (f.search) {
        const pattern = `%${escapeLike(f.search)}%`
        const search = or(
          ilike(operationalBranches.code, pattern),
          ilike(operationalBranches.name, pattern)
        )
        if (search) conditions.push(search)
      }
      const where = and(...conditions)

      const rows = await exec(tx)
        .select()
        .from(operationalBranches)
        .where(where)
        .orderBy(desc(operationalBranches.isDefault), asc(operationalBranches.name), asc(operationalBranches.id))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(operationalBranches)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    /**
     * Active branches for the picker, default first then label. A single page in B1: the picker
     * searches instead of scrolling, and B3 adds member scope and a cursor together.
     */
    async listOptions(orgId: string, f: OperationalBranchOptionFilters, tx?: Tx): Promise<OperationalBranch[]> {
      const conditions: SQL[] = [
        eq(operationalBranches.orgId, orgId),
        eq(operationalBranches.status, "ACTIVE"),
      ]
      if (f.search) {
        const pattern = `%${escapeLike(f.search)}%`
        const search = or(
          ilike(operationalBranches.code, pattern),
          ilike(operationalBranches.name, pattern)
        )
        if (search) conditions.push(search)
      }
      return exec(tx)
        .select()
        .from(operationalBranches)
        .where(and(...conditions))
        .orderBy(desc(operationalBranches.isDefault), asc(operationalBranches.name), asc(operationalBranches.id))
        .limit(f.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: OperationalBranchPatch,
      tx?: Tx
    ): Promise<WriteResult<OperationalBranch>> {
      try {
        const [row] = await exec(tx)
          .update(operationalBranches)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(operationalBranches.orgId, orgId), eq(operationalBranches.id, id)))
          .returning()
        // `returning()` after a successful insert always yields the row.
        return { ok: true, row: row as OperationalBranch }
      } catch (err) {
        const c = constraintOf(err, "23505")
        if (c === "ux_operational_branch_org_code") return { ok: false, reason: "code_taken" }
        if (c === "ux_operational_branch_org_default") return { ok: false, reason: "default_taken" }
        throw err
      }
    },

    /** Drops the organization's current default so another branch can take the flag. */
    async clearDefault(orgId: string, tx: Tx): Promise<void> {
      await tx
        .update(operationalBranches)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(and(eq(operationalBranches.orgId, orgId), eq(operationalBranches.isDefault, true)))
    },

    /** Deletes the row; a foreign key from another table (restrict) reports it as in use. */
    async delete(orgId: string, id: string, tx?: Tx): Promise<{ ok: true } | { ok: false; reason: "in_use" }> {
      try {
        await exec(tx)
          .delete(operationalBranches)
          .where(and(eq(operationalBranches.orgId, orgId), eq(operationalBranches.id, id)))
        return { ok: true }
      } catch (err) {
        if (constraintOf(err, "23503") !== null) return { ok: false, reason: "in_use" }
        throw err
      }
    },
  }
}
