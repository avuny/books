import {
  and,
  asc,
  desc,
  eq,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrFinalSettlementLines,
  hrFinalSettlements,
  type DB,
  type HrFinalSettlement,
  type HrFinalSettlementLine,
  type NewHrFinalSettlement,
  type NewHrFinalSettlementLine,
  type Tx,
} from "@avuny/db"
import type {
  FinalSettlementLineKind,
  FinalSettlementStatus,
} from "@avuny/contracts/onboarding"

/* ------------------------------------------------------------ settlements */

export interface FinalSettlementListFilters {
  employeeId?: string
  status?: FinalSettlementStatus
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type FinalSettlementPatch = Partial<
  Pick<
    NewHrFinalSettlement,
    | "status"
    | "approvalNote"
    | "reviewedBy"
    | "reviewedAt"
    | "approvedBy"
    | "approvedAt"
    | "postedAt"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveSettlement = (orgId: string) =>
  and(eq(hrFinalSettlements.orgId, orgId), isNull(hrFinalSettlements.deletedAt))

export function createFinalSettlementRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrFinalSettlement, "orgId">,
    tx?: Tx
  ): Promise<HrFinalSettlement> {
    const [row] = await exec(tx)
      .insert(hrFinalSettlements)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Final settlement insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrFinalSettlement | null> {
    const query = exec(tx)
      .select()
      .from(hrFinalSettlements)
      .where(and(aliveSettlement(orgId), eq(hrFinalSettlements.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: FinalSettlementListFilters,
    tx?: Tx
  ): Promise<{ rows: HrFinalSettlement[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveSettlement(orgId)]
    if (filters.employeeId) {
      conditions.push(eq(hrFinalSettlements.employeeId, filters.employeeId))
    }
    if (filters.status) {
      conditions.push(eq(hrFinalSettlements.status, filters.status))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrFinalSettlements.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrFinalSettlements)
      .where(where)
      .orderBy(desc(hrFinalSettlements.createdAt), desc(hrFinalSettlements.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrFinalSettlements)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: FinalSettlementPatch,
    tx?: Tx
  ): Promise<HrFinalSettlement | null> {
    const [row] = await exec(tx)
      .update(hrFinalSettlements)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveSettlement(orgId), eq(hrFinalSettlements.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrFinalSettlement | null> {
    const [row] = await exec(tx)
      .update(hrFinalSettlements)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveSettlement(orgId), eq(hrFinalSettlements.id, id)))
      .returning()
    return row ?? null
  }

  /**
   * The live (DRAFT / REVIEWED / APPROVED) settlement for one
   * employee, if any. Enforces the one-live-settlement rule
   * (HR_FINAL_SETTLEMENT_INVALID_STATE). A POSTED settlement does
   * not block a new one.
   */
  async function findActiveByEmployee(
    orgId: string,
    employeeId: string,
    tx?: Tx
  ): Promise<HrFinalSettlement | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrFinalSettlements)
      .where(
        and(
          aliveSettlement(orgId),
          eq(hrFinalSettlements.employeeId, employeeId),
          sql`${hrFinalSettlements.status} IN ('DRAFT', 'REVIEWED', 'APPROVED')`
        )
      )
      .limit(1)
    return row ?? null
  }

  /** How many live settlements are in any of the given statuses. */
  async function countByStatuses(
    orgId: string,
    statuses: FinalSettlementStatus[],
    tx?: Tx
  ): Promise<number> {
    if (statuses.length === 0) return 0
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrFinalSettlements)
      .where(
        and(
          aliveSettlement(orgId),
          sql`${hrFinalSettlements.status} IN (${sql.join(
            statuses.map((s) => sql`${s}`),
            sql`, `
          )})`
        )
      )
    return counted?.count ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    list,
    update,
    softDelete,
    findActiveByEmployee,
    countByStatuses,
  }
}

/* -------------------------------------------------------- settlement lines */

export interface FinalSettlementLineListFilters {
  kind?: FinalSettlementLineKind
  page: number
  pageSize: number
}

export type FinalSettlementLinePatch = Partial<
  Pick<
    NewHrFinalSettlementLine,
    "label" | "amountMinor" | "balanceHalfUnits" | "isPayable" | "note"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveLine = (orgId: string) =>
  and(
    eq(hrFinalSettlementLines.orgId, orgId),
    isNull(hrFinalSettlementLines.deletedAt)
  )

export function createFinalSettlementLineRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrFinalSettlementLine, "orgId">,
    tx?: Tx
  ): Promise<HrFinalSettlementLine> {
    const [row] = await exec(tx)
      .insert(hrFinalSettlementLines)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Final settlement line insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    settlementId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrFinalSettlementLine | null> {
    const query = exec(tx)
      .select()
      .from(hrFinalSettlementLines)
      .where(
        and(
          aliveLine(orgId),
          eq(hrFinalSettlementLines.settlementId, settlementId),
          eq(hrFinalSettlementLines.id, id)
        )
      )
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    settlementId: string,
    filters: FinalSettlementLineListFilters,
    tx?: Tx
  ): Promise<{ rows: HrFinalSettlementLine[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      aliveLine(orgId),
      eq(hrFinalSettlementLines.settlementId, settlementId),
    ]
    if (filters.kind) {
      conditions.push(eq(hrFinalSettlementLines.kind, filters.kind))
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrFinalSettlementLines)
      .where(where)
      .orderBy(
        asc(hrFinalSettlementLines.sortOrder),
        asc(hrFinalSettlementLines.id)
      )
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrFinalSettlementLines)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  /**
   * Every alive line of a settlement, in worksheet order. Used by
   * the service to derive the settlement totals at read time.
   */
  async function listBySettlement(
    orgId: string,
    settlementId: string,
    tx?: Tx
  ): Promise<HrFinalSettlementLine[]> {
    return exec(tx)
      .select()
      .from(hrFinalSettlementLines)
      .where(
        and(
          aliveLine(orgId),
          eq(hrFinalSettlementLines.settlementId, settlementId)
        )
      )
      .orderBy(
        asc(hrFinalSettlementLines.sortOrder),
        asc(hrFinalSettlementLines.id)
      )
  }

  /** Lines for a page of settlements in one query (list totals). */
  async function listBySettlementIds(
    orgId: string,
    settlementIds: string[],
    tx?: Tx
  ): Promise<Map<string, HrFinalSettlementLine[]>> {
    const bySettlement = new Map<string, HrFinalSettlementLine[]>()
    if (settlementIds.length === 0) return bySettlement
    const rows = await exec(tx)
      .select()
      .from(hrFinalSettlementLines)
      .where(
        and(
          aliveLine(orgId),
          sql`${hrFinalSettlementLines.settlementId} IN (${sql.join(
            settlementIds.map((id) => sql`${id}`),
            sql`, `
          )})`
        )
      )
      .orderBy(
        asc(hrFinalSettlementLines.sortOrder),
        asc(hrFinalSettlementLines.id)
      )
    for (const row of rows) {
      const list = bySettlement.get(row.settlementId) ?? []
      list.push(row)
      bySettlement.set(row.settlementId, list)
    }
    return bySettlement
  }

  async function update(
    orgId: string,
    settlementId: string,
    id: string,
    patch: FinalSettlementLinePatch,
    tx?: Tx
  ): Promise<HrFinalSettlementLine | null> {
    const [row] = await exec(tx)
      .update(hrFinalSettlementLines)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          aliveLine(orgId),
          eq(hrFinalSettlementLines.settlementId, settlementId),
          eq(hrFinalSettlementLines.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    settlementId: string,
    id: string,
    tx?: Tx
  ): Promise<HrFinalSettlementLine | null> {
    const [row] = await exec(tx)
      .update(hrFinalSettlementLines)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveLine(orgId),
          eq(hrFinalSettlementLines.settlementId, settlementId),
          eq(hrFinalSettlementLines.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  /**
   * Soft-delete every alive line of a settlement. Called in the same
   * transaction as the settlement soft-delete, so nested rows go
   * invisible with their parent.
   */
  async function softDeleteBySettlement(
    orgId: string,
    settlementId: string,
    tx?: Tx
  ): Promise<number> {
    const rows = await exec(tx)
      .update(hrFinalSettlementLines)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveLine(orgId),
          eq(hrFinalSettlementLines.settlementId, settlementId)
        )
      )
      .returning({ id: hrFinalSettlementLines.id })
    return rows.length
  }

  /** Highest sortOrder of a settlement's alive lines (null when empty). */
  async function findMaxSortOrder(
    orgId: string,
    settlementId: string,
    tx?: Tx
  ): Promise<number | null> {
    const [row] = await exec(tx)
      .select({ max: sql<number | null>`max(${hrFinalSettlementLines.sortOrder})` })
      .from(hrFinalSettlementLines)
      .where(
        and(
          aliveLine(orgId),
          eq(hrFinalSettlementLines.settlementId, settlementId)
        )
      )
    return row?.max ?? null
  }

  return {
    transaction,
    insert,
    findById,
    list,
    listBySettlement,
    listBySettlementIds,
    update,
    softDelete,
    softDeleteBySettlement,
    findMaxSortOrder,
  }
}
