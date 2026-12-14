import {
  and,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrApplicants,
  hrApplications,
  type DB,
  type HrApplicant,
  type NewHrApplicant,
  type Tx,
} from "@avuny/db"
import type {
  ApplicantSource,
  ApplicantStatus,
} from "@avuny/contracts/recruitment"

export interface ApplicantListFilters {
  status?: ApplicantStatus
  source?: ApplicantSource
  search?: string
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type ApplicantPatch = Partial<
  Pick<NewHrApplicant, "fullName" | "email" | "phone" | "source">
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(hrApplicants.orgId, orgId), isNull(hrApplicants.deletedAt))

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function searchCondition(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`
  return sql`(${hrApplicants.fullName} ILIKE ${pattern} OR ${hrApplicants.email} ILIKE ${pattern} OR ${hrApplicants.phone} ILIKE ${pattern})`
}

export function createApplicantRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrApplicant, "orgId">,
    tx?: Tx
  ): Promise<HrApplicant> {
    const [row] = await exec(tx)
      .insert(hrApplicants)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Applicant insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrApplicant | null> {
    const query = exec(tx)
      .select()
      .from(hrApplicants)
      .where(and(alive(orgId), eq(hrApplicants.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /** Duplicate detection (D-REC-9): same email or same phone in the org. */
  async function findDuplicates(
    orgId: string,
    input: { email?: string | null; phone?: string | null },
    tx?: Tx
  ): Promise<HrApplicant[]> {
    const conditions: SQL[] = []
    if (input.email) {
      conditions.push(eq(hrApplicants.email, input.email))
    }
    if (input.phone) {
      conditions.push(eq(hrApplicants.phone, input.phone))
    }
    if (conditions.length === 0) return []
    return exec(tx)
      .select()
      .from(hrApplicants)
      .where(and(alive(orgId), or(...conditions)))
      .orderBy(desc(hrApplicants.createdAt), desc(hrApplicants.id))
      .limit(5)
  }

  async function list(
    orgId: string,
    filters: ApplicantListFilters,
    tx?: Tx
  ): Promise<{ rows: HrApplicant[]; total: number }> {
    const conditions: (SQL | undefined)[] = [alive(orgId)]
    if (filters.status) {
      conditions.push(eq(hrApplicants.status, filters.status))
    }
    if (filters.source) {
      conditions.push(eq(hrApplicants.source, filters.source))
    }
    if (filters.search) {
      conditions.push(searchCondition(filters.search))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrApplicants.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrApplicants)
      .where(where)
      .orderBy(desc(hrApplicants.createdAt), desc(hrApplicants.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrApplicants)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: ApplicantPatch,
    tx?: Tx
  ): Promise<HrApplicant | null> {
    const [row] = await exec(tx)
      .update(hrApplicants)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrApplicants.id, id)))
      .returning()
    return row ?? null
  }

  /**
   * Stamp consent at application creation (D-REC-12): the applicant's
   * consent flag and timestamp are set in the same transaction as the
   * application insert.
   */
  async function setConsent(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrApplicant | null> {
    const [row] = await exec(tx)
      .update(hrApplicants)
      .set({
        consentGiven: true,
        consentGivenAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(alive(orgId), eq(hrApplicants.id, id)))
      .returning()
    return row ?? null
  }

  /** Withdraw consent: status WITHDRAWN + personal fields nulled (D-REC-26). */
  async function withdrawConsent(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrApplicant | null> {
    const [row] = await exec(tx)
      .update(hrApplicants)
      .set({
        status: "WITHDRAWN",
        fullName: null,
        email: null,
        phone: null,
        updatedAt: new Date(),
      })
      .where(and(alive(orgId), eq(hrApplicants.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrApplicant | null> {
    const [row] = await exec(tx)
      .update(hrApplicants)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrApplicants.id, id)))
      .returning()
    return row ?? null
  }

  /** How many live applications does this applicant have (delete blocker). */
  async function countApplications(
    orgId: string,
    applicantId: string,
    tx?: Tx
  ): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrApplications)
      .where(
        and(
          eq(hrApplications.orgId, orgId),
          eq(hrApplications.applicantId, applicantId),
          isNull(hrApplications.deletedAt)
        )
      )
    return counted?.count ?? 0
  }

  /**
   * Retention batch (D-REC-27): anonymise up to `limit` applicants whose
   * consent is withdrawn or whose retention period expired. Personal
   * fields are nulled; rows and aggregate counts stay (AC4). Idempotent:
   * a re-run finds nothing to do.
   */
  async function anonymizeExpired(
    orgId: string,
    limit: number,
    periodDays: number | null,
    tx?: Tx
  ): Promise<number> {
    const conditions: SQL[] = [
      eq(hrApplicants.orgId, orgId),
      isNull(hrApplicants.deletedAt),
      eq(hrApplicants.status, "WITHDRAWN"),
    ]
    if (periodDays !== null) {
      conditions.push(
        sql`${hrApplicants.updatedAt} < now() - (${periodDays}::text || ' days')::interval`
      )
    }
    const rows = await exec(tx)
      .select({ id: hrApplicants.id })
      .from(hrApplicants)
      .where(
        and(
          ...conditions,
          // Idempotent: a re-run skips rows whose personal fields are
          // already nulled, so it finds nothing to do. (`or()` returns
          // `SQL | undefined`, so it lives here — `and()` accepts it —
          // not in the `SQL[]` above.)
          or(
            isNotNull(hrApplicants.fullName),
            isNotNull(hrApplicants.email),
            isNotNull(hrApplicants.phone)
          )
        )
      )
      .orderBy(hrApplicants.updatedAt)
      .limit(limit)
    if (rows.length === 0) return 0
    await exec(tx)
      .update(hrApplicants)
      .set({
        fullName: null,
        email: null,
        phone: null,
        updatedAt: new Date(),
      })
      .where(
        sql`${hrApplicants.id} IN (${sql.join(
          rows.map((r) => sql`${r.id}`),
          sql`, `
        )})`
      )
    return rows.length
  }

  return {
    transaction,
    insert,
    findById,
    findDuplicates,
    list,
    update,
    setConsent,
    withdrawConsent,
    softDelete,
    countApplications,
    anonymizeExpired,
  }
}
