import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  attachments,
  hrCertificationReminders,
  hrCertifications,
  type DB,
  type HrCertification,
  type HrCertificationReminder,
  type NewHrCertification,
  type NewHrCertificationReminder,
  type Tx,
} from "@avuny/db"
import type { CertificationReminderStatus } from "@avuny/contracts/training"

/**
 * Certification list filters. Validity is derived (D-TRN-6), so the
 * service translates it into the explicit date/revoked conditions
 * below against the organization-zone "today" — the repository stays
 * a plain org-scoped query builder (performance precedent).
 */
export interface CertificationListFilters {
  employeeId?: string
  courseId?: string
  search?: string
  page: number
  pageSize: number
  /** Scope filter: only rows of these employees (undefined = all). */
  employeeIds?: string[]
  /** Only revoked rows (validity REVOKED). */
  revokedOnly?: boolean
  /** Exclude revoked rows (every other validity, expiring list). */
  notRevoked?: boolean
  /** Only rows with no expiry (validity NO_EXPIRY). */
  noExpiryOnly?: boolean
  /** expires_on >= this ISO date (inclusive). */
  expiresOnFrom?: string
  /** expires_on <= this ISO date (inclusive). */
  expiresOnTo?: string
  /** expires_on < this ISO date (validity EXPIRED, against today). */
  expiresOnBefore?: string
  /**
   * Expiring-list window (D-TRN-10): expires_on within
   * [expiresOnFrom, expiresOnTo], or — with includeExpired — any
   * expires_on <= expiresOnTo, already-expired rows included and
   * flagged by their derived EXPIRED validity.
   */
  includeExpired?: boolean
  /** "expiresOn" for the expiring list; default newest first. */
  orderBy?: "createdAt" | "expiresOn"
}

export type CertificationPatch = Partial<
  Pick<
    NewHrCertification,
    | "nameEn"
    | "nameAr"
    | "certificateNumber"
    | "issuedOn"
    | "expiresOn"
    | "revokedAt"
    | "revokedReason"
  >
>

export interface CertificationReminderListFilters {
  certificationId?: string
  employeeId?: string
  status?: CertificationReminderStatus
  page: number
  pageSize: number
  /** Scope filter: only rows of these employees (undefined = all). */
  employeeIds?: string[]
}

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveCertification = (orgId: string) =>
  and(eq(hrCertifications.orgId, orgId), isNull(hrCertifications.deletedAt))

const aliveReminder = (orgId: string) =>
  and(
    eq(hrCertificationReminders.orgId, orgId),
    isNull(hrCertificationReminders.deletedAt)
  )

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function certificationSearchCondition(search: string): SQL {
  // Name snapshot only: the certificate number is detail-only
  // (D-TRN-14), so searching by it must not confirm it exists.
  const pattern = `%${escapeLike(search)}%`
  return sql`(${hrCertifications.nameEn} ILIKE ${pattern} OR ${hrCertifications.nameAr} ILIKE ${pattern})`
}

export function createCertificationRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrCertification, "orgId">,
    tx?: Tx
  ): Promise<HrCertification> {
    const [row] = await exec(tx)
      .insert(hrCertifications)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Certification insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrCertification | null> {
    const query = exec(tx)
      .select()
      .from(hrCertifications)
      .where(and(aliveCertification(orgId), eq(hrCertifications.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /** Batch read for reminder DTO resolution; empty input returns []. */
  async function findByIds(
    orgId: string,
    ids: readonly string[],
    tx?: Tx
  ): Promise<HrCertification[]> {
    if (ids.length === 0) return []
    return exec(tx)
      .select()
      .from(hrCertifications)
      .where(
        and(aliveCertification(orgId), inArray(hrCertifications.id, [...ids]))
      )
  }

  async function list(
    orgId: string,
    filters: CertificationListFilters,
    tx?: Tx
  ): Promise<{ rows: HrCertification[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveCertification(orgId)]
    if (filters.employeeId) {
      conditions.push(eq(hrCertifications.employeeId, filters.employeeId))
    }
    if (filters.courseId) {
      conditions.push(eq(hrCertifications.courseId, filters.courseId))
    }
    if (filters.search) {
      conditions.push(certificationSearchCondition(filters.search))
    }
    if (filters.employeeIds) {
      conditions.push(
        filters.employeeIds.length === 0
          ? sql`false`
          : inArray(hrCertifications.employeeId, filters.employeeIds)
      )
    }
    if (filters.revokedOnly) {
      conditions.push(isNotNull(hrCertifications.revokedAt))
    }
    if (filters.notRevoked) {
      conditions.push(isNull(hrCertifications.revokedAt))
    }
    if (filters.noExpiryOnly) {
      conditions.push(isNull(hrCertifications.expiresOn))
    }
    if (filters.expiresOnBefore) {
      conditions.push(
        sql`${hrCertifications.expiresOn} < ${filters.expiresOnBefore}`
      )
    }
    if (filters.includeExpired && filters.expiresOnTo) {
      // Window plus already-expired: expires_on <= window end.
      conditions.push(lte(hrCertifications.expiresOn, filters.expiresOnTo))
    } else {
      if (filters.expiresOnFrom) {
        conditions.push(gte(hrCertifications.expiresOn, filters.expiresOnFrom))
      }
      if (filters.expiresOnTo) {
        conditions.push(lte(hrCertifications.expiresOn, filters.expiresOnTo))
      }
    }
    const where = and(...conditions)
    const order =
      filters.orderBy === "expiresOn"
        ? [asc(hrCertifications.expiresOn), asc(hrCertifications.id)]
        : [desc(hrCertifications.createdAt), desc(hrCertifications.id)]
    const rows = await exec(tx)
      .select()
      .from(hrCertifications)
      .where(where)
      .orderBy(...order)
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrCertifications)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: CertificationPatch,
    tx?: Tx
  ): Promise<HrCertification | null> {
    const [row] = await exec(tx)
      .update(hrCertifications)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveCertification(orgId), eq(hrCertifications.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrCertification | null> {
    const [row] = await exec(tx)
      .update(hrCertifications)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveCertification(orgId), eq(hrCertifications.id, id)))
      .returning()
    return row ?? null
  }

  /** Alive certification counts per course (course DTO + delete guard). */
  async function countByCourseIds(
    orgId: string,
    courseIds: readonly string[],
    tx?: Tx
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    if (courseIds.length === 0) return counts
    const rows = await exec(tx)
      .select({
        courseId: hrCertifications.courseId,
        count: sql<number>`count(*)::int`,
      })
      .from(hrCertifications)
      .where(
        and(
          aliveCertification(orgId),
          inArray(hrCertifications.courseId, [...courseIds])
        )
      )
      .groupBy(hrCertifications.courseId)
    for (const row of rows) {
      if (row.courseId) counts.set(row.courseId, row.count)
    }
    return counts
  }

  /**
   * Mandatory coverage (D-TRN-9): (employee, course) pairs holding a
   * non-revoked certification for one of the mandatory courses that
   * has not expired in the organization zone (expires_on null or
   * >= today). The gap report is active employees × mandatory
   * courses minus this set.
   */
  async function listMandatoryCoverage(
    orgId: string,
    courseIds: readonly string[],
    today: string,
    tx?: Tx
  ): Promise<{ employeeId: string; courseId: string }[]> {
    if (courseIds.length === 0) return []
    const rows = await exec(tx)
      .select({
        employeeId: hrCertifications.employeeId,
        courseId: hrCertifications.courseId,
      })
      .from(hrCertifications)
      .where(
        and(
          aliveCertification(orgId),
          inArray(hrCertifications.courseId, [...courseIds]),
          isNull(hrCertifications.revokedAt),
          or(
            isNull(hrCertifications.expiresOn),
            gte(hrCertifications.expiresOn, today)
          )
        )
      )
    return rows.filter(
      (r): r is { employeeId: string; courseId: string } => r.courseId !== null
    )
  }

  /**
   * Reminder candidates (D-TRN-11): non-revoked certifications whose
   * expires_on falls in [today, today + largest lead], oldest expiry
   * first, bounded by `limit` so one run is a bounded batch. The
   * service decides per lead time whether a reminder is due.
   */
  async function listReminderCandidates(
    orgId: string,
    window: { today: string; expiresOnTo: string; limit: number },
    tx?: Tx
  ): Promise<HrCertification[]> {
    return exec(tx)
      .select()
      .from(hrCertifications)
      .where(
        and(
          aliveCertification(orgId),
          isNull(hrCertifications.revokedAt),
          gte(hrCertifications.expiresOn, window.today),
          lte(hrCertifications.expiresOn, window.expiresOnTo)
        )
      )
      .orderBy(asc(hrCertifications.expiresOn), asc(hrCertifications.id))
      .limit(window.limit)
  }

  /**
   * Renewal check (D-TRN-11): another non-revoked certification for
   * the same employee + course that outlives this one (later
   * expires_on, or no expiry). A renewed certification stops pending
   * reminders and creates no new ones. Course-less certifications
   * have no renewal identity and never match.
   */
  async function hasNewerCertification(
    orgId: string,
    certification: HrCertification,
    tx?: Tx
  ): Promise<boolean> {
    if (!certification.courseId || !certification.expiresOn) return false
    const [row] = await exec(tx)
      .select({ id: hrCertifications.id })
      .from(hrCertifications)
      .where(
        and(
          aliveCertification(orgId),
          eq(hrCertifications.employeeId, certification.employeeId),
          eq(hrCertifications.courseId, certification.courseId),
          ne(hrCertifications.id, certification.id),
          isNull(hrCertifications.revokedAt),
          or(
            isNull(hrCertifications.expiresOn),
            gt(hrCertifications.expiresOn, certification.expiresOn)
          )
        )
      )
      .limit(1)
    return row !== undefined
  }

  /**
   * Alive attachments on this certification (delete guard, D-TRN-6).
   * Reads the attachments table by target only — training never
   * imports the attachment server module (reader C §9.6), so no
   * module-dependency edge is created.
   */
  async function countAttachments(
    orgId: string,
    certificationId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(attachments)
      .where(
        and(
          eq(attachments.orgId, orgId),
          eq(attachments.targetType, "hr_certification"),
          eq(attachments.targetId, certificationId),
          isNull(attachments.deletedAt)
        )
      )
    return row?.count ?? 0
  }

  /**
   * HR reports (#476, D-REP-12): slim expiring-certificate rows for
   * a scope-restricted employee set — non-revoked, expires_on on or
   * before the window end (already-expired rows included; the
   * caller splits expired from expiring against the organization-
   * zone today). The certificate number is deliberately not
   * selected: it is detail-only (D-TRN-14) and never appears in a
   * report. Organization-scoped; an empty employee set reads
   * nothing.
   */
  async function listExpiringForReport(
    orgId: string,
    input: { employeeIds: readonly string[]; expiresOnTo: string },
    tx?: Tx
  ): Promise<
    {
      employeeId: string
      courseId: string | null
      certificateNameEn: string | null
      certificateNameAr: string | null
      expiresOn: string
    }[]
  > {
    if (input.employeeIds.length === 0) return []
    const rows = await exec(tx)
      .select({
        employeeId: hrCertifications.employeeId,
        courseId: hrCertifications.courseId,
        certificateNameEn: hrCertifications.nameEn,
        certificateNameAr: hrCertifications.nameAr,
        expiresOn: hrCertifications.expiresOn,
      })
      .from(hrCertifications)
      .where(
        and(
          aliveCertification(orgId),
          inArray(hrCertifications.employeeId, [...input.employeeIds]),
          isNull(hrCertifications.revokedAt),
          isNotNull(hrCertifications.expiresOn),
          lte(hrCertifications.expiresOn, input.expiresOnTo)
        )
      )
      .orderBy(asc(hrCertifications.expiresOn), asc(hrCertifications.id))
    return rows.filter(
      (row): row is typeof row & { expiresOn: string } =>
        row.expiresOn !== null
    )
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
    listMandatoryCoverage,
    listExpiringForReport,
    listReminderCandidates,
    hasNewerCertification,
    countAttachments,
  }
}

/**
 * Reminder rows ride in the certification aggregate file (nested
 * rows, no registry resource, D-TRN-11 — performance nested-row
 * precedent: feedback/revision repositories live in
 * review.repository.ts).
 */
export function createCertificationReminderRepository({
  db,
}: {
  db: DB | Tx
}) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  /**
   * Idempotent insert (AC3): the unique key is
   * (org, certification, lead_days, expires_on), so re-running the
   * job inserts nothing new. Returns the created row, or null when
   * the reminder already existed.
   */
  async function insertIfAbsent(
    orgId: string,
    values: Omit<NewHrCertificationReminder, "orgId">,
    tx?: Tx
  ): Promise<HrCertificationReminder | null> {
    const [row] = await exec(tx)
      .insert(hrCertificationReminders)
      .values({ ...values, orgId })
      .onConflictDoNothing({
        target: [
          hrCertificationReminders.orgId,
          hrCertificationReminders.certificationId,
          hrCertificationReminders.leadDays,
          hrCertificationReminders.expiresOn,
        ],
      })
      .returning()
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: CertificationReminderListFilters,
    tx?: Tx
  ): Promise<{ rows: HrCertificationReminder[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveReminder(orgId)]
    if (filters.certificationId) {
      conditions.push(
        eq(hrCertificationReminders.certificationId, filters.certificationId)
      )
    }
    if (filters.employeeId) {
      conditions.push(
        eq(hrCertificationReminders.employeeId, filters.employeeId)
      )
    }
    if (filters.status) {
      conditions.push(eq(hrCertificationReminders.status, filters.status))
    }
    if (filters.employeeIds) {
      conditions.push(
        filters.employeeIds.length === 0
          ? sql`false`
          : inArray(hrCertificationReminders.employeeId, filters.employeeIds)
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrCertificationReminders)
      .where(where)
      .orderBy(
        desc(hrCertificationReminders.createdAt),
        desc(hrCertificationReminders.id)
      )
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrCertificationReminders)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  /** Every alive reminder for one certification (delete guard). */
  async function countByCertification(
    orgId: string,
    certificationId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrCertificationReminders)
      .where(
        and(
          aliveReminder(orgId),
          eq(hrCertificationReminders.certificationId, certificationId)
        )
      )
    return row?.count ?? 0
  }

  /** Pending reminders (canDisable, D-TRN-12). */
  async function countPending(orgId: string, tx?: Tx): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrCertificationReminders)
      .where(
        and(aliveReminder(orgId), eq(hrCertificationReminders.status, "PENDING"))
      )
    return row?.count ?? 0
  }

  /** Bounded pending sweep for the reminder job, oldest first. */
  async function listPending(
    orgId: string,
    limit: number,
    tx?: Tx
  ): Promise<HrCertificationReminder[]> {
    return exec(tx)
      .select()
      .from(hrCertificationReminders)
      .where(
        and(aliveReminder(orgId), eq(hrCertificationReminders.status, "PENDING"))
      )
      .orderBy(
        asc(hrCertificationReminders.expiresOn),
        asc(hrCertificationReminders.id)
      )
      .limit(limit)
  }

  /**
   * Move one pending reminder to SENT or CANCELLED. Only PENDING rows
   * move, so a re-run never rewrites a settled reminder; returns the
   * updated row or null when it was no longer pending.
   */
  async function settlePending(
    orgId: string,
    id: string,
    status: "SENT" | "CANCELLED",
    tx?: Tx
  ): Promise<HrCertificationReminder | null> {
    const [row] = await exec(tx)
      .update(hrCertificationReminders)
      .set({ status, updatedAt: new Date() })
      .where(
        and(
          aliveReminder(orgId),
          eq(hrCertificationReminders.id, id),
          eq(hrCertificationReminders.status, "PENDING")
        )
      )
      .returning()
    return row ?? null
  }

  /**
   * Cancel every pending reminder for a certification (revoked,
   * renewed, or expiry date changed, D-TRN-11). With
   * `exceptExpiresOn`, reminders keyed to the new expiry survive.
   * Returns how many were cancelled.
   */
  async function cancelPendingForCertification(
    orgId: string,
    certificationId: string,
    opts?: { exceptExpiresOn?: string },
    tx?: Tx
  ): Promise<number> {
    const conditions: (SQL | undefined)[] = [
      aliveReminder(orgId),
      eq(hrCertificationReminders.certificationId, certificationId),
      eq(hrCertificationReminders.status, "PENDING"),
    ]
    if (opts?.exceptExpiresOn) {
      conditions.push(
        ne(hrCertificationReminders.expiresOn, opts.exceptExpiresOn)
      )
    }
    const rows = await exec(tx)
      .update(hrCertificationReminders)
      .set({ status: "CANCELLED", updatedAt: new Date() })
      .where(and(...conditions))
      .returning({ id: hrCertificationReminders.id })
    return rows.length
  }

  return {
    transaction,
    insertIfAbsent,
    list,
    countByCertification,
    countPending,
    listPending,
    settlePending,
    cancelPendingForCertification,
  }
}
