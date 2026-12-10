import {
  and,
  desc,
  eq,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrApplications,
  hrInterviews,
  hrOffers,
  type DB,
  type HrApplication,
  type NewHrApplication,
  type Tx,
} from "@avuny/db"
import type { ApplicationStage } from "@avuny/contracts/recruitment"

export interface ApplicationListFilters {
  stage?: ApplicationStage
  openingId?: string
  applicantId?: string
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type ApplicationPatch = Partial<
  Pick<NewHrApplication, "stage" | "rejectionReason" | "employeeId">
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(hrApplications.orgId, orgId), isNull(hrApplications.deletedAt))

export function createApplicationRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrApplication, "orgId">,
    tx?: Tx
  ): Promise<HrApplication> {
    const [row] = await exec(tx)
      .insert(hrApplications)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Application insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrApplication | null> {
    const query = exec(tx)
      .select()
      .from(hrApplications)
      .where(and(alive(orgId), eq(hrApplications.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /** A second ACTIVE application for the same applicant + opening (D-REC-20). */
  async function findActiveByApplicantAndOpening(
    orgId: string,
    applicantId: string,
    openingId: string,
    tx?: Tx
  ): Promise<HrApplication | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrApplications)
      .where(
        and(
          alive(orgId),
          eq(hrApplications.applicantId, applicantId),
          eq(hrApplications.openingId, openingId),
          sql`${hrApplications.stage} NOT IN ('HIRED', 'REJECTED')`
        )
      )
      .limit(1)
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: ApplicationListFilters,
    tx?: Tx
  ): Promise<{ rows: HrApplication[]; total: number }> {
    const conditions: (SQL | undefined)[] = [alive(orgId)]
    if (filters.stage) {
      conditions.push(eq(hrApplications.stage, filters.stage))
    }
    if (filters.openingId) {
      conditions.push(eq(hrApplications.openingId, filters.openingId))
    }
    if (filters.applicantId) {
      conditions.push(eq(hrApplications.applicantId, filters.applicantId))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrApplications.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrApplications)
      .where(where)
      .orderBy(desc(hrApplications.createdAt), desc(hrApplications.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrApplications)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: ApplicationPatch,
    tx?: Tx
  ): Promise<HrApplication | null> {
    const [row] = await exec(tx)
      .update(hrApplications)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrApplications.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrApplication | null> {
    const [row] = await exec(tx)
      .update(hrApplications)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrApplications.id, id)))
      .returning()
    return row ?? null
  }

  /** How many live interviews does this application have. */
  async function countInterviews(
    orgId: string,
    applicationId: string,
    tx?: Tx
  ): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrInterviews)
      .where(
        and(
          eq(hrInterviews.orgId, orgId),
          eq(hrInterviews.applicationId, applicationId),
          isNull(hrInterviews.deletedAt)
        )
      )
    return counted?.count ?? 0
  }

  /** How many live offers does this application have. */
  async function countOffers(
    orgId: string,
    applicationId: string,
    tx?: Tx
  ): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrOffers)
      .where(
        and(
          eq(hrOffers.orgId, orgId),
          eq(hrOffers.applicationId, applicationId),
          isNull(hrOffers.deletedAt)
        )
      )
    return counted?.count ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    findActiveByApplicantAndOpening,
    list,
    update,
    softDelete,
    countInterviews,
    countOffers,
  }
}
