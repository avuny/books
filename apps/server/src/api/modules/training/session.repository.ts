import { and, desc, eq, gt, inArray, isNull, sql, type SQL } from "drizzle-orm"
import {
  hrTrainingSessions,
  type DB,
  type HrTrainingSession,
  type NewHrTrainingSession,
  type Tx,
} from "@avuny/db"
import {
  TRAINING_SESSION_BLOCKING_STATUSES,
  type TrainingSessionStatus,
} from "@avuny/contracts/training"

export interface TrainingSessionListFilters {
  courseId?: string
  status?: TrainingSessionStatus
  search?: string
  page: number
  pageSize: number
}

export type TrainingSessionPatch = Partial<
  Pick<
    NewHrTrainingSession,
    | "titleEn"
    | "titleAr"
    | "startsAt"
    | "endsAt"
    | "location"
    | "capacity"
    | "trainerEmployeeId"
    | "trainerName"
    | "status"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveSession = (orgId: string) =>
  and(eq(hrTrainingSessions.orgId, orgId), isNull(hrTrainingSessions.deletedAt))

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function sessionSearchCondition(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`
  return sql`(${hrTrainingSessions.titleEn} ILIKE ${pattern} OR ${hrTrainingSessions.titleAr} ILIKE ${pattern} OR ${hrTrainingSessions.location} ILIKE ${pattern} OR ${hrTrainingSessions.trainerName} ILIKE ${pattern})`
}

export function createTrainingSessionRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrTrainingSession, "orgId">,
    tx?: Tx
  ): Promise<HrTrainingSession> {
    const [row] = await exec(tx)
      .insert(hrTrainingSessions)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Training session insert returned no row")
    return row
  }

  /**
   * With `lock`, the row is taken `for no key update`: the capacity
   * transaction (D-TRN-5, AC1) locks the session row so concurrent
   * enrollment creates serialise on it before counting seats.
   */
  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrTrainingSession | null> {
    const query = exec(tx)
      .select()
      .from(hrTrainingSessions)
      .where(and(aliveSession(orgId), eq(hrTrainingSessions.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /** Batch read for DTO resolution; empty input returns []. */
  async function findByIds(
    orgId: string,
    ids: readonly string[],
    tx?: Tx
  ): Promise<HrTrainingSession[]> {
    if (ids.length === 0) return []
    return exec(tx)
      .select()
      .from(hrTrainingSessions)
      .where(
        and(aliveSession(orgId), inArray(hrTrainingSessions.id, [...ids]))
      )
  }

  async function list(
    orgId: string,
    filters: TrainingSessionListFilters,
    tx?: Tx
  ): Promise<{ rows: HrTrainingSession[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveSession(orgId)]
    if (filters.courseId) {
      conditions.push(eq(hrTrainingSessions.courseId, filters.courseId))
    }
    if (filters.status) {
      conditions.push(eq(hrTrainingSessions.status, filters.status))
    }
    if (filters.search) {
      conditions.push(sessionSearchCondition(filters.search))
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrTrainingSessions)
      .where(where)
      .orderBy(desc(hrTrainingSessions.startsAt), desc(hrTrainingSessions.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrTrainingSessions)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: TrainingSessionPatch,
    tx?: Tx
  ): Promise<HrTrainingSession | null> {
    const [row] = await exec(tx)
      .update(hrTrainingSessions)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveSession(orgId), eq(hrTrainingSessions.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrTrainingSession | null> {
    const [row] = await exec(tx)
      .update(hrTrainingSessions)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveSession(orgId), eq(hrTrainingSessions.id, id)))
      .returning()
    return row ?? null
  }

  /** Alive session counts per course (course DTO + delete guard). */
  async function countByCourseIds(
    orgId: string,
    courseIds: readonly string[],
    tx?: Tx
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    if (courseIds.length === 0) return counts
    const rows = await exec(tx)
      .select({
        courseId: hrTrainingSessions.courseId,
        count: sql<number>`count(*)::int`,
      })
      .from(hrTrainingSessions)
      .where(
        and(
          aliveSession(orgId),
          inArray(hrTrainingSessions.courseId, [...courseIds])
        )
      )
      .groupBy(hrTrainingSessions.courseId)
    for (const row of rows) counts.set(row.courseId, row.count)
    return counts
  }

  /**
   * Future DRAFT/SCHEDULED sessions (canDisable, D-TRN-12): live work
   * that switching the module off would hide. Past or terminal
   * sessions are history and never block.
   */
  async function countFutureBlocking(
    orgId: string,
    now: Date,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrTrainingSessions)
      .where(
        and(
          aliveSession(orgId),
          inArray(hrTrainingSessions.status, [
            ...TRAINING_SESSION_BLOCKING_STATUSES,
          ]),
          gt(hrTrainingSessions.startsAt, now)
        )
      )
    return row?.count ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    findByIds,
    list,
    update,
    softDelete,
    countByCourseIds,
    countFutureBlocking,
  }
}
