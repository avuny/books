import {
  and,
  desc,
  eq,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrInterviewFeedback,
  hrInterviews,
  type DB,
  type HrInterview,
  type HrInterviewFeedback,
  type NewHrInterview,
  type NewHrInterviewFeedback,
  type Tx,
} from "@avuny/db"

export interface InterviewListFilters {
  applicationId?: string
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type InterviewPatch = Partial<
  Pick<NewHrInterview, "scheduledAt" | "interviewers">
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(hrInterviews.orgId, orgId), isNull(hrInterviews.deletedAt))

export function createInterviewRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrInterview, "orgId">,
    tx?: Tx
  ): Promise<HrInterview> {
    const [row] = await exec(tx)
      .insert(hrInterviews)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Interview insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrInterview | null> {
    const query = exec(tx)
      .select()
      .from(hrInterviews)
      .where(and(alive(orgId), eq(hrInterviews.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: InterviewListFilters,
    tx?: Tx
  ): Promise<{ rows: HrInterview[]; total: number }> {
    const conditions: (SQL | undefined)[] = [alive(orgId)]
    if (filters.applicationId) {
      conditions.push(eq(hrInterviews.applicationId, filters.applicationId))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrInterviews.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrInterviews)
      .where(where)
      .orderBy(desc(hrInterviews.scheduledAt), desc(hrInterviews.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrInterviews)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: InterviewPatch,
    tx?: Tx
  ): Promise<HrInterview | null> {
    const [row] = await exec(tx)
      .update(hrInterviews)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrInterviews.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrInterview | null> {
    const [row] = await exec(tx)
      .update(hrInterviews)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrInterviews.id, id)))
      .returning()
    return row ?? null
  }

  /** How many feedback rows does this interview have (delete blocker). */
  async function countFeedback(
    orgId: string,
    interviewId: string,
    tx?: Tx
  ): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrInterviewFeedback)
      .where(
        and(
          eq(hrInterviewFeedback.orgId, orgId),
          eq(hrInterviewFeedback.interviewId, interviewId)
        )
      )
    return counted?.count ?? 0
  }

  /* ---------------- feedback (append-only history, no soft delete) ------- */

  async function insertFeedback(
    orgId: string,
    values: Omit<NewHrInterviewFeedback, "orgId">,
    tx?: Tx
  ): Promise<HrInterviewFeedback> {
    const [row] = await exec(tx)
      .insert(hrInterviewFeedback)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Interview feedback insert returned no row")
    return row
  }

  async function findFeedbackByInterviewer(
    orgId: string,
    interviewId: string,
    interviewerId: string,
    tx?: Tx
  ): Promise<HrInterviewFeedback | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrInterviewFeedback)
      .where(
        and(
          eq(hrInterviewFeedback.orgId, orgId),
          eq(hrInterviewFeedback.interviewId, interviewId),
          eq(hrInterviewFeedback.interviewerId, interviewerId)
        )
      )
      .limit(1)
    return row ?? null
  }

  async function listFeedback(
    orgId: string,
    interviewId: string,
    tx?: Tx
  ): Promise<HrInterviewFeedback[]> {
    return exec(tx)
      .select()
      .from(hrInterviewFeedback)
      .where(
        and(
          eq(hrInterviewFeedback.orgId, orgId),
          eq(hrInterviewFeedback.interviewId, interviewId)
        )
      )
      .orderBy(desc(hrInterviewFeedback.createdAt), desc(hrInterviewFeedback.id))
  }

  return {
    transaction,
    insert,
    findById,
    list,
    update,
    softDelete,
    countFeedback,
    insertFeedback,
    findFeedbackByInterviewer,
    listFeedback,
  }
}
