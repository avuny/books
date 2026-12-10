import {
  and,
  asc,
  desc,
  eq,
  ilike,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrApplications,
  hrJobOpenings,
  type DB,
  type HrJobOpening,
  type NewHrJobOpening,
  type Tx,
} from "@avuny/db"
import type { JobOpeningStatus } from "@avuny/contracts/recruitment"

export interface JobOpeningListFilters {
  status?: JobOpeningStatus
  positionId?: string
  search?: string
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type JobOpeningPatch = Partial<
  Pick<
    NewHrJobOpening,
    | "positionId"
    | "headcount"
    | "descriptionEn"
    | "descriptionAr"
    | "status"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(hrJobOpenings.orgId, orgId), isNull(hrJobOpenings.deletedAt))

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function searchCondition(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`
  return sql`(${hrJobOpenings.descriptionEn} ILIKE ${pattern} OR ${hrJobOpenings.descriptionAr} ILIKE ${pattern})`
}

export function createJobOpeningRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrJobOpening, "orgId">,
    tx?: Tx
  ): Promise<HrJobOpening> {
    const [row] = await exec(tx)
      .insert(hrJobOpenings)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Job opening insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrJobOpening | null> {
    const query = exec(tx)
      .select()
      .from(hrJobOpenings)
      .where(and(alive(orgId), eq(hrJobOpenings.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: JobOpeningListFilters,
    tx?: Tx
  ): Promise<{ rows: HrJobOpening[]; total: number }> {
    const conditions: (SQL | undefined)[] = [alive(orgId)]
    if (filters.status) {
      conditions.push(eq(hrJobOpenings.status, filters.status))
    }
    if (filters.positionId) {
      conditions.push(eq(hrJobOpenings.positionId, filters.positionId))
    }
    if (filters.search) {
      conditions.push(searchCondition(filters.search))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrJobOpenings.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrJobOpenings)
      .where(where)
      .orderBy(desc(hrJobOpenings.createdAt), desc(hrJobOpenings.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrJobOpenings)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: JobOpeningPatch,
    tx?: Tx
  ): Promise<HrJobOpening | null> {
    const [row] = await exec(tx)
      .update(hrJobOpenings)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrJobOpenings.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrJobOpening | null> {
    const [row] = await exec(tx)
      .update(hrJobOpenings)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrJobOpenings.id, id)))
      .returning()
    return row ?? null
  }

  /** How many applications of this opening are in stage HIRED (D-REC-16). */
  async function countHired(
    orgId: string,
    openingId: string,
    tx?: Tx
  ): Promise<number> {
    const counts = await countHiredMany(orgId, [openingId], tx)
    return counts.get(openingId) ?? 0
  }

  /** Hired counts for a page of openings in one query (D-REC-16). */
  async function countHiredMany(
    orgId: string,
    openingIds: string[],
    tx?: Tx
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    if (openingIds.length === 0) return counts
    const rows = await exec(tx)
      .select({
        openingId: hrApplications.openingId,
        count: sql<number>`count(*)::int`,
      })
      .from(hrApplications)
      .where(
        and(
          eq(hrApplications.orgId, orgId),
          sql`${hrApplications.openingId} IN (${sql.join(
            openingIds.map((id) => sql`${id}`),
            sql`, `
          )})`,
          eq(hrApplications.stage, "HIRED"),
          isNull(hrApplications.deletedAt)
        )
      )
      .groupBy(hrApplications.openingId)
    for (const row of rows) counts.set(row.openingId, row.count)
    return counts
  }

  /** How many live applications does this opening have (delete blocker). */
  async function countApplications(
    orgId: string,
    openingId: string,
    tx?: Tx
  ): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrApplications)
      .where(
        and(
          eq(hrApplications.orgId, orgId),
          eq(hrApplications.openingId, openingId),
          isNull(hrApplications.deletedAt)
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
    countHired,
    countHiredMany,
    countApplications,
  }
}
