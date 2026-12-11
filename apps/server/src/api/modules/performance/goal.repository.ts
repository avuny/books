import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrGoals,
  type DB,
  type HrGoal,
  type NewHrGoal,
  type Tx,
} from "@avuny/db"
import type { GoalStatus } from "@avuny/contracts/performance"

export interface GoalListFilters {
  employeeId?: string
  cycleId?: string
  status?: GoalStatus
  search?: string
  page: number
  pageSize: number
  /** Scope filter: only rows of these employees (undefined = all). */
  employeeIds?: string[]
}

export type GoalPatch = Partial<
  Pick<
    NewHrGoal,
    | "cycleId"
    | "title"
    | "target"
    | "weightBps"
    | "dueDate"
    | "progress"
    | "status"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveGoal = (orgId: string) =>
  and(eq(hrGoals.orgId, orgId), isNull(hrGoals.deletedAt))

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function goalSearchCondition(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`
  return sql`(${hrGoals.title} ILIKE ${pattern} OR ${hrGoals.target} ILIKE ${pattern})`
}

export function createGoalRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrGoal, "orgId">,
    tx?: Tx
  ): Promise<HrGoal> {
    const [row] = await exec(tx)
      .insert(hrGoals)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Goal insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrGoal | null> {
    const query = exec(tx)
      .select()
      .from(hrGoals)
      .where(and(aliveGoal(orgId), eq(hrGoals.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: GoalListFilters,
    tx?: Tx
  ): Promise<{ rows: HrGoal[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveGoal(orgId)]
    if (filters.employeeId) {
      conditions.push(eq(hrGoals.employeeId, filters.employeeId))
    }
    if (filters.cycleId) {
      conditions.push(eq(hrGoals.cycleId, filters.cycleId))
    }
    if (filters.status) {
      conditions.push(eq(hrGoals.status, filters.status))
    }
    if (filters.search) {
      conditions.push(goalSearchCondition(filters.search))
    }
    if (filters.employeeIds) {
      conditions.push(
        filters.employeeIds.length === 0
          ? sql`false`
          : inArray(hrGoals.employeeId, filters.employeeIds)
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrGoals)
      .where(where)
      .orderBy(desc(hrGoals.createdAt), desc(hrGoals.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrGoals)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: GoalPatch,
    tx?: Tx
  ): Promise<HrGoal | null> {
    const [row] = await exec(tx)
      .update(hrGoals)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveGoal(orgId), eq(hrGoals.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrGoal | null> {
    const [row] = await exec(tx)
      .update(hrGoals)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveGoal(orgId), eq(hrGoals.id, id)))
      .returning()
    return row ?? null
  }

  /** Count of alive goals in the given statuses (canDisable). */
  async function countByStatuses(
    orgId: string,
    statuses: readonly GoalStatus[],
    tx?: Tx
  ): Promise<number> {
    if (statuses.length === 0) return 0
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrGoals)
      .where(and(aliveGoal(orgId), inArray(hrGoals.status, [...statuses])))
    return row?.count ?? 0
  }

  /**
   * Sum of `weight_bps` for one employee's alive goals in one cycle,
   * excluding CANCELLED goals (abandoned work carries no review
   * weight — R1, D-PERF-5). Goals with no cycle never reach this
   * query: the caller passes the cycle being closed. Returns 0 when
   * the employee has no goals in the cycle.
   */
  async function sumWeightsByEmployeeAndCycle(
    orgId: string,
    employeeId: string,
    cycleId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ sum: sql<number>`coalesce(sum(${hrGoals.weightBps}), 0)::int` })
      .from(hrGoals)
      .where(
        and(
          aliveGoal(orgId),
          eq(hrGoals.employeeId, employeeId),
          eq(hrGoals.cycleId, cycleId),
          sql`${hrGoals.status} <> 'CANCELLED'`
        )
      )
    return row?.sum ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    list,
    update,
    softDelete,
    countByStatuses,
    sumWeightsByEmployeeAndCycle,
  }
}
