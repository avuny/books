import { and, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm"
import {
  hrCourses,
  type DB,
  type HrCourse,
  type NewHrCourse,
  type Tx,
} from "@avuny/db"
import type { CourseStatus } from "@avuny/contracts/training"

export interface CourseListFilters {
  status?: CourseStatus
  mandatory?: boolean
  search?: string
  page: number
  pageSize: number
}

export type CoursePatch = Partial<
  Pick<
    NewHrCourse,
    | "code"
    | "nameEn"
    | "nameAr"
    | "descriptionEn"
    | "descriptionAr"
    | "durationMinutes"
    | "providerName"
    | "mandatory"
    | "validityMonths"
    | "status"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveCourse = (orgId: string) =>
  and(eq(hrCourses.orgId, orgId), isNull(hrCourses.deletedAt))

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function courseSearchCondition(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`
  return sql`(${hrCourses.code} ILIKE ${pattern} OR ${hrCourses.nameEn} ILIKE ${pattern} OR ${hrCourses.nameAr} ILIKE ${pattern})`
}

export function createCourseRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrCourse, "orgId">,
    tx?: Tx
  ): Promise<HrCourse> {
    const [row] = await exec(tx)
      .insert(hrCourses)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Course insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrCourse | null> {
    const query = exec(tx)
      .select()
      .from(hrCourses)
      .where(and(aliveCourse(orgId), eq(hrCourses.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /** Batch read for DTO name resolution; empty input returns []. */
  async function findByIds(
    orgId: string,
    ids: readonly string[],
    tx?: Tx
  ): Promise<HrCourse[]> {
    if (ids.length === 0) return []
    return exec(tx)
      .select()
      .from(hrCourses)
      .where(and(aliveCourse(orgId), inArray(hrCourses.id, [...ids])))
  }

  /**
   * The alive course holding this code, case-insensitively (D-TRN-2;
   * the DB guard is the unique index on (org_id, lower(code))). The
   * service refuses HR_COURSE_CODE_TAKEN from this read so the race
   * loser gets the domain error shape from the index only in the
   * narrow concurrent window.
   */
  async function findByCode(
    orgId: string,
    code: string,
    tx?: Tx
  ): Promise<HrCourse | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrCourses)
      .where(
        and(
          aliveCourse(orgId),
          sql`lower(${hrCourses.code}) = lower(${code})`
        )
      )
      .limit(1)
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: CourseListFilters,
    tx?: Tx
  ): Promise<{ rows: HrCourse[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveCourse(orgId)]
    if (filters.status) {
      conditions.push(eq(hrCourses.status, filters.status))
    }
    if (filters.mandatory !== undefined) {
      conditions.push(eq(hrCourses.mandatory, filters.mandatory))
    }
    if (filters.search) {
      conditions.push(courseSearchCondition(filters.search))
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrCourses)
      .where(where)
      .orderBy(desc(hrCourses.createdAt), desc(hrCourses.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrCourses)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  /**
   * Every alive mandatory ACTIVE course (mandatory-gap scan, D-TRN-9).
   * Archived mandatory courses no longer demand coverage. Bounded by
   * the catalog size; the gap report paginates its own output.
   */
  async function listMandatoryActive(
    orgId: string,
    tx?: Tx
  ): Promise<HrCourse[]> {
    return exec(tx)
      .select()
      .from(hrCourses)
      .where(
        and(
          aliveCourse(orgId),
          eq(hrCourses.mandatory, true),
          eq(hrCourses.status, "ACTIVE")
        )
      )
      .orderBy(hrCourses.code, hrCourses.id)
  }

  async function update(
    orgId: string,
    id: string,
    patch: CoursePatch,
    tx?: Tx
  ): Promise<HrCourse | null> {
    const [row] = await exec(tx)
      .update(hrCourses)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveCourse(orgId), eq(hrCourses.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrCourse | null> {
    const [row] = await exec(tx)
      .update(hrCourses)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveCourse(orgId), eq(hrCourses.id, id)))
      .returning()
    return row ?? null
  }

  return {
    transaction,
    insert,
    findById,
    findByIds,
    findByCode,
    list,
    listMandatoryActive,
    update,
    softDelete,
  }
}
