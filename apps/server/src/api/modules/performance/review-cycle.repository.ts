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
  hrReviewCycles,
  hrReviewTemplates,
  type DB,
  type HrReviewCycle,
  type HrReviewTemplate,
  type NewHrReviewCycle,
  type NewHrReviewTemplate,
  type Tx,
} from "@avuny/db"
import type { ReviewCycleStatus } from "@avuny/contracts/performance"

export interface ReviewCycleListFilters {
  status?: ReviewCycleStatus
  search?: string
  page: number
  pageSize: number
}

export type ReviewCyclePatch = Partial<
  Pick<
    NewHrReviewCycle,
    "name" | "periodStart" | "periodEnd" | "status" | "templateId"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveCycle = (orgId: string) =>
  and(eq(hrReviewCycles.orgId, orgId), isNull(hrReviewCycles.deletedAt))

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function cycleSearchCondition(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`
  return sql`${hrReviewCycles.name} ILIKE ${pattern}`
}

export function createReviewCycleRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrReviewCycle, "orgId">,
    tx?: Tx
  ): Promise<HrReviewCycle> {
    const [row] = await exec(tx)
      .insert(hrReviewCycles)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Review cycle insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrReviewCycle | null> {
    const query = exec(tx)
      .select()
      .from(hrReviewCycles)
      .where(and(aliveCycle(orgId), eq(hrReviewCycles.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: ReviewCycleListFilters,
    tx?: Tx
  ): Promise<{ rows: HrReviewCycle[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveCycle(orgId)]
    if (filters.status) {
      conditions.push(eq(hrReviewCycles.status, filters.status))
    }
    if (filters.search) {
      conditions.push(cycleSearchCondition(filters.search))
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrReviewCycles)
      .where(where)
      .orderBy(desc(hrReviewCycles.createdAt), desc(hrReviewCycles.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviewCycles)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: ReviewCyclePatch,
    tx?: Tx
  ): Promise<HrReviewCycle | null> {
    const [row] = await exec(tx)
      .update(hrReviewCycles)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveCycle(orgId), eq(hrReviewCycles.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrReviewCycle | null> {
    const [row] = await exec(tx)
      .update(hrReviewCycles)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveCycle(orgId), eq(hrReviewCycles.id, id)))
      .returning()
    return row ?? null
  }

  /** Count of alive cycles in the given statuses (canDisable). */
  async function countByStatuses(
    orgId: string,
    statuses: readonly ReviewCycleStatus[],
    tx?: Tx
  ): Promise<number> {
    if (statuses.length === 0) return 0
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviewCycles)
      .where(
        and(aliveCycle(orgId), inArray(hrReviewCycles.status, [...statuses]))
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
  }
}

/* ------------------------------------------------- templates (nested) */

export interface ReviewTemplateListFilters {
  search?: string
  page: number
  pageSize: number
}

export type ReviewTemplatePatch = Partial<
  Pick<NewHrReviewTemplate, "name" | "sections" | "ratingScale" | "isActive">
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveTemplate = (orgId: string) =>
  and(
    eq(hrReviewTemplates.orgId, orgId),
    isNull(hrReviewTemplates.deletedAt)
  )

export function createReviewTemplateRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrReviewTemplate, "orgId">,
    tx?: Tx
  ): Promise<HrReviewTemplate> {
    const [row] = await exec(tx)
      .insert(hrReviewTemplates)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Review template insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    cycleId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrReviewTemplate | null> {
    const query = exec(tx)
      .select()
      .from(hrReviewTemplates)
      .where(
        and(
          aliveTemplate(orgId),
          eq(hrReviewTemplates.cycleId, cycleId),
          eq(hrReviewTemplates.id, id)
        )
      )
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /**
   * Find a template by id alone (no cycle scoping). Used to resolve
   * a cycle's `template_id` pointer, which may dangle: a template
   * deleted while its cycle still points at it resolves to null and
   * the caller treats the cycle as template-less (soft refs tolerate
   * dangling links, org-chart precedent).
   */
  async function findByIdAnyCycle(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrReviewTemplate | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrReviewTemplates)
      .where(and(aliveTemplate(orgId), eq(hrReviewTemplates.id, id)))
      .limit(1)
    return row ?? null
  }

  async function list(
    orgId: string,
    cycleId: string,
    filters: ReviewTemplateListFilters,
    tx?: Tx
  ): Promise<{ rows: HrReviewTemplate[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      aliveTemplate(orgId),
      eq(hrReviewTemplates.cycleId, cycleId),
    ]
    if (filters.search) {
      const pattern = `%${escapeLike(filters.search)}%`
      conditions.push(sql`${hrReviewTemplates.name} ILIKE ${pattern}`)
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrReviewTemplates)
      .where(where)
      .orderBy(desc(hrReviewTemplates.createdAt), desc(hrReviewTemplates.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviewTemplates)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    cycleId: string,
    id: string,
    patch: ReviewTemplatePatch,
    tx?: Tx
  ): Promise<HrReviewTemplate | null> {
    const [row] = await exec(tx)
      .update(hrReviewTemplates)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          aliveTemplate(orgId),
          eq(hrReviewTemplates.cycleId, cycleId),
          eq(hrReviewTemplates.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    cycleId: string,
    id: string,
    tx?: Tx
  ): Promise<HrReviewTemplate | null> {
    const [row] = await exec(tx)
      .update(hrReviewTemplates)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveTemplate(orgId),
          eq(hrReviewTemplates.cycleId, cycleId),
          eq(hrReviewTemplates.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  /** Template count for one cycle (cycle detail, template tab). */
  async function countByCycle(
    orgId: string,
    cycleId: string,
    tx?: Tx
  ): Promise<number> {
    const [row] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrReviewTemplates)
      .where(
        and(aliveTemplate(orgId), eq(hrReviewTemplates.cycleId, cycleId))
      )
    return row?.count ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    findByIdAnyCycle,
    list,
    update,
    softDelete,
    countByCycle,
  }
}
