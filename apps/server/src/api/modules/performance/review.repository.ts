import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrFeedbackRequests,
  hrReviewRevisions,
  hrReviews,
  type DB,
  type HrFeedbackRequest,
  type HrReview,
  type HrReviewRevision,
  type NewHrFeedbackRequest,
  type NewHrReview,
  type NewHrReviewRevision,
  type Tx,
} from "@avuny/db"
import type {
  FeedbackRequestStatus,
  ReviewStatus,
} from "@avuny/contracts/performance"

export interface ReviewListFilters {
  cycleId?: string
  employeeId?: string
  status?: ReviewStatus
  page: number
  pageSize: number
  /** Scope filter: only rows of these employees (undefined = all). */
  employeeIds?: string[]
}

export type ReviewPatch = Partial<
  Pick<
    NewHrReview,
    | "status"
    | "selfSections"
    | "managerSections"
    | "finalRating"
    | "submittedAt"
    | "reviewedAt"
    | "closedAt"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveReview = (orgId: string) =>
  and(eq(hrReviews.orgId, orgId), isNull(hrReviews.deletedAt))

export function createReviewRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrReview, "orgId">,
    tx?: Tx
  ): Promise<HrReview> {
    const [row] = await exec(tx)
      .insert(hrReviews)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Review insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrReview | null> {
    const query = exec(tx)
      .select()
      .from(hrReviews)
      .where(and(aliveReview(orgId), eq(hrReviews.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: ReviewListFilters,
    tx?: Tx
  ): Promise<{ rows: HrReview[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveReview(orgId)]
    if (filters.cycleId) {
      conditions.push(eq(hrReviews.cycleId, filters.cycleId))
    }
    if (filters.employeeId) {
      conditions.push(eq(hrReviews.employeeId, filters.employeeId))
    }
    if (filters.status) {
      conditions.push(eq(hrReviews.status, filters.status))
    }
    if (filters.employeeIds) {
      conditions.push(
        filters.employeeIds.length === 0
          ? sql`false`
          : inArray(hrReviews.employeeId, filters.employeeIds)
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrReviews)
      .where(where)
      .orderBy(desc(hrReviews.createdAt), desc(hrReviews.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviews)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: ReviewPatch,
    tx?: Tx
  ): Promise<HrReview | null> {
    const [row] = await exec(tx)
      .update(hrReviews)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveReview(orgId), eq(hrReviews.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrReview | null> {
    const [row] = await exec(tx)
      .update(hrReviews)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveReview(orgId), eq(hrReviews.id, id)))
      .returning()
    return row ?? null
  }

  /** Count of alive reviews in the given statuses (canDisable). */
  async function countByStatuses(
    orgId: string,
    statuses: readonly ReviewStatus[],
    tx?: Tx
  ): Promise<number> {
    if (statuses.length === 0) return 0
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviews)
      .where(and(aliveReview(orgId), inArray(hrReviews.status, [...statuses])))
    return row?.count ?? 0
  }

  /** Review count for one cycle (cycle DTO `reviewCount`). */
  async function countByCycle(
    orgId: string,
    cycleId: string,
    tx?: Tx
  ): Promise<number> {
    const counts = await countByCycleMany(orgId, [cycleId], tx)
    return counts.get(cycleId) ?? 0
  }

  /** Review counts for a page of cycles in one query. */
  async function countByCycleMany(
    orgId: string,
    cycleIds: string[],
    tx?: Tx
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    if (cycleIds.length === 0) return counts
    const rows = await exec(tx)
      .select({
        cycleId: hrReviews.cycleId,
        count: sql<number>`count(*)::int`,
      })
      .from(hrReviews)
      .where(
        and(
          aliveReview(orgId),
          inArray(hrReviews.cycleId, cycleIds)
        )
      )
      .groupBy(hrReviews.cycleId)
    for (const row of rows) counts.set(row.cycleId, row.count)
    return counts
  }

  /**
   * Alive reviews of a cycle that are not CLOSED. Cycle close
   * (D-PERF-4) requires this to be 0.
   */
  async function countNonClosedByCycle(
    orgId: string,
    cycleId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviews)
      .where(
        and(
          aliveReview(orgId),
          eq(hrReviews.cycleId, cycleId),
          sql`${hrReviews.status} <> 'CLOSED'`
        )
      )
    return row?.count ?? 0
  }

  /**
   * Alive reviews referencing a template. Template delete
   * (D-PERF-1) is refused while this is > 0.
   */
  async function countByTemplate(
    orgId: string,
    templateId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviews)
      .where(
        and(aliveReview(orgId), eq(hrReviews.templateId, templateId))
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
    countByStatuses,
    countByCycle,
    countByCycleMany,
    countNonClosedByCycle,
    countByTemplate,
  }
}

/* ------------------------------------------------- feedback (nested) */

export interface FeedbackRequestListFilters {
  status?: FeedbackRequestStatus
  page: number
  pageSize: number
}

export type FeedbackRequestPatch = Partial<
  Pick<NewHrFeedbackRequest, "isAnonymous" | "status" | "response" | "submittedAt">
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveFeedback = (orgId: string) =>
  and(
    eq(hrFeedbackRequests.orgId, orgId),
    isNull(hrFeedbackRequests.deletedAt)
  )

export function createFeedbackRequestRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrFeedbackRequest, "orgId">,
    tx?: Tx
  ): Promise<HrFeedbackRequest> {
    const [row] = await exec(tx)
      .insert(hrFeedbackRequests)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Feedback request insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    reviewId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrFeedbackRequest | null> {
    const query = exec(tx)
      .select()
      .from(hrFeedbackRequests)
      .where(
        and(
          aliveFeedback(orgId),
          eq(hrFeedbackRequests.reviewId, reviewId),
          eq(hrFeedbackRequests.id, id)
        )
      )
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    reviewId: string,
    filters: FeedbackRequestListFilters,
    tx?: Tx
  ): Promise<{ rows: HrFeedbackRequest[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      aliveFeedback(orgId),
      eq(hrFeedbackRequests.reviewId, reviewId),
    ]
    if (filters.status) {
      conditions.push(eq(hrFeedbackRequests.status, filters.status))
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrFeedbackRequests)
      .where(where)
      .orderBy(desc(hrFeedbackRequests.createdAt), desc(hrFeedbackRequests.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrFeedbackRequests)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    reviewId: string,
    id: string,
    patch: FeedbackRequestPatch,
    tx?: Tx
  ): Promise<HrFeedbackRequest | null> {
    const [row] = await exec(tx)
      .update(hrFeedbackRequests)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          aliveFeedback(orgId),
          eq(hrFeedbackRequests.reviewId, reviewId),
          eq(hrFeedbackRequests.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    reviewId: string,
    id: string,
    tx?: Tx
  ): Promise<HrFeedbackRequest | null> {
    const [row] = await exec(tx)
      .update(hrFeedbackRequests)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveFeedback(orgId),
          eq(hrFeedbackRequests.reviewId, reviewId),
          eq(hrFeedbackRequests.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  /** Count of alive requests in the given statuses (canDisable). */
  async function countByStatuses(
    orgId: string,
    statuses: readonly FeedbackRequestStatus[],
    tx?: Tx
  ): Promise<number> {
    if (statuses.length === 0) return 0
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrFeedbackRequests)
      .where(
        and(
          aliveFeedback(orgId),
          inArray(hrFeedbackRequests.status, [...statuses])
        )
      )
    return row?.count ?? 0
  }

  /**
   * SUBMITTED anonymous requests on a review — the responder count
   * the R3 threshold (D-PERF-7) is measured against. Named responses
   * never need the threshold (they are shown as named feedback), so
   * only anonymous submissions count.
   */
  async function countSubmittedAnonymous(
    orgId: string,
    reviewId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrFeedbackRequests)
      .where(
        and(
          aliveFeedback(orgId),
          eq(hrFeedbackRequests.reviewId, reviewId),
          eq(hrFeedbackRequests.isAnonymous, true),
          eq(hrFeedbackRequests.status, "SUBMITTED")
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
    countByStatuses,
    countSubmittedAnonymous,
  }
}

/* ------------------------------------------------- revisions (append-only) */

export interface ReviewRevisionListFilters {
  page: number
  pageSize: number
}

/**
 * Append-only revision log (R2, D-PERF-8, job-history precedent):
 * insert + list only. There is deliberately no update or delete for
 * this table — a correction is a new row with a required reason, and
 * history rows are never deleted (no `deleted_at` on the table).
 */
export function createReviewRevisionRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insertRevision(
    orgId: string,
    values: Omit<NewHrReviewRevision, "orgId">,
    tx?: Tx
  ): Promise<HrReviewRevision> {
    const [row] = await exec(tx)
      .insert(hrReviewRevisions)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Review revision insert returned no row")
    return row
  }

  async function listRevisions(
    orgId: string,
    reviewId: string,
    filters: ReviewRevisionListFilters,
    tx?: Tx
  ): Promise<{ rows: HrReviewRevision[]; total: number }> {
    const where = and(
      eq(hrReviewRevisions.orgId, orgId),
      eq(hrReviewRevisions.reviewId, reviewId)
    )
    const rows = await exec(tx)
      .select()
      .from(hrReviewRevisions)
      .where(where)
      .orderBy(desc(hrReviewRevisions.createdAt), desc(hrReviewRevisions.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviewRevisions)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  return {
    transaction,
    insertRevision,
    listRevisions,
  }
}
