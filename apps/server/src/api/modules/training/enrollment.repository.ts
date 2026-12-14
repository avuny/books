import { and, desc, eq, gt, inArray, isNull, sql, type SQL } from "drizzle-orm"
import {
  hrEnrollments,
  hrTrainingSessions,
  type DB,
  type HrEnrollment,
  type NewHrEnrollment,
  type Tx,
} from "@avuny/db"
import {
  ENROLLMENT_ACTIVE_STATUSES,
  ENROLLMENT_SEAT_CONSUMING_STATUSES,
  type EnrollmentStatus,
} from "@avuny/contracts/training"

export interface EnrollmentListFilters {
  sessionId?: string
  employeeId?: string
  status?: EnrollmentStatus
  page: number
  pageSize: number
  /** Scope filter: only rows of these employees (undefined = all). */
  employeeIds?: string[]
}

export type EnrollmentPatch = Partial<
  Pick<NewHrEnrollment, "status" | "result" | "notes">
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveEnrollment = (orgId: string) =>
  and(eq(hrEnrollments.orgId, orgId), isNull(hrEnrollments.deletedAt))

export function createEnrollmentRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrEnrollment, "orgId">,
    tx?: Tx
  ): Promise<HrEnrollment> {
    const [row] = await exec(tx)
      .insert(hrEnrollments)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Enrollment insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrEnrollment | null> {
    const query = exec(tx)
      .select()
      .from(hrEnrollments)
      .where(and(aliveEnrollment(orgId), eq(hrEnrollments.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: EnrollmentListFilters,
    tx?: Tx
  ): Promise<{ rows: HrEnrollment[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveEnrollment(orgId)]
    if (filters.sessionId) {
      conditions.push(eq(hrEnrollments.sessionId, filters.sessionId))
    }
    if (filters.employeeId) {
      conditions.push(eq(hrEnrollments.employeeId, filters.employeeId))
    }
    if (filters.status) {
      conditions.push(eq(hrEnrollments.status, filters.status))
    }
    if (filters.employeeIds) {
      conditions.push(
        filters.employeeIds.length === 0
          ? sql`false`
          : inArray(hrEnrollments.employeeId, filters.employeeIds)
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrEnrollments)
      .where(where)
      .orderBy(desc(hrEnrollments.createdAt), desc(hrEnrollments.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrEnrollments)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: EnrollmentPatch,
    tx?: Tx
  ): Promise<HrEnrollment | null> {
    const [row] = await exec(tx)
      .update(hrEnrollments)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveEnrollment(orgId), eq(hrEnrollments.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrEnrollment | null> {
    const [row] = await exec(tx)
      .update(hrEnrollments)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveEnrollment(orgId), eq(hrEnrollments.id, id)))
      .returning()
    return row ?? null
  }

  /**
   * Seat-consuming enrollments (ENROLLED + ATTENDED, D-TRN-4) in one
   * session. Read inside the capacity transaction after the session
   * row lock (D-TRN-5, AC1), so the count cannot race another create.
   */
  async function countSeatConsuming(
    orgId: string,
    sessionId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrEnrollments)
      .where(
        and(
          aliveEnrollment(orgId),
          eq(hrEnrollments.sessionId, sessionId),
          inArray(hrEnrollments.status, [
            ...ENROLLMENT_SEAT_CONSUMING_STATUSES,
          ])
        )
      )
    return row?.count ?? 0
  }

  /** Seat-consuming counts per session (session DTO enrolledCount). */
  async function countSeatConsumingBySessionIds(
    orgId: string,
    sessionIds: readonly string[],
    tx?: Tx
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    if (sessionIds.length === 0) return counts
    const rows = await exec(tx)
      .select({
        sessionId: hrEnrollments.sessionId,
        count: sql<number>`count(*)::int`,
      })
      .from(hrEnrollments)
      .where(
        and(
          aliveEnrollment(orgId),
          inArray(hrEnrollments.sessionId, [...sessionIds]),
          inArray(hrEnrollments.status, [
            ...ENROLLMENT_SEAT_CONSUMING_STATUSES,
          ])
        )
      )
      .groupBy(hrEnrollments.sessionId)
    for (const row of rows) counts.set(row.sessionId, row.count)
    return counts
  }

  /**
   * The duplicate guard read (D-TRN-4): an alive non-CANCELLED
   * enrollment for the same employee + session. The partial unique
   * index expresses the same rule in the DB; this read (inside the
   * session row lock) turns it into HR_ENROLLMENT_DUPLICATE.
   */
  async function findActiveDuplicate(
    orgId: string,
    sessionId: string,
    employeeId: string,
    tx?: Tx
  ): Promise<HrEnrollment | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrEnrollments)
      .where(
        and(
          aliveEnrollment(orgId),
          eq(hrEnrollments.sessionId, sessionId),
          eq(hrEnrollments.employeeId, employeeId),
          inArray(hrEnrollments.status, [...ENROLLMENT_ACTIVE_STATUSES])
        )
      )
      .limit(1)
    return row ?? null
  }

  /** Every alive enrollment in a session (session delete guard). */
  async function countBySession(
    orgId: string,
    sessionId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrEnrollments)
      .where(
        and(
          aliveEnrollment(orgId),
          eq(hrEnrollments.sessionId, sessionId)
        )
      )
    return row?.count ?? 0
  }

  /**
   * ENROLLED enrollments on future sessions (canDisable, D-TRN-12).
   * The session is a soft reference, so this joins on the id and
   * re-checks org + alive on both sides; an enrollment whose session
   * row is gone cannot be future work and does not block.
   */
  async function countEnrolledOnFutureSessions(
    orgId: string,
    now: Date,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrEnrollments)
      .innerJoin(
        hrTrainingSessions,
        and(
          eq(hrTrainingSessions.id, hrEnrollments.sessionId),
          eq(hrTrainingSessions.orgId, orgId),
          isNull(hrTrainingSessions.deletedAt)
        )
      )
      .where(
        and(
          aliveEnrollment(orgId),
          eq(hrEnrollments.status, "ENROLLED"),
          gt(hrTrainingSessions.startsAt, now)
        )
      )
    return row?.count ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    list,
    update,
    softDelete,
    countSeatConsuming,
    countSeatConsumingBySessionIds,
    findActiveDuplicate,
    countBySession,
    countEnrolledOnFutureSessions,
  }
}
