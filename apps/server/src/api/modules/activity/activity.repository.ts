import type { ActivityType } from "@avuny/contracts/activity"
import type {
  CrmActivity,
  DB,
  NewCrmActivity,
  Tx,
} from "@avuny/db"
import { crmActivities } from "@avuny/db"
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm"

// ── filter types ────────────────────────────────────────────────────────────

export type ActivityListFilters = {
  leadId?: string
  opportunityId?: string
  type?: ActivityType
  assigneeId?: string
  /** true → only COMPLETED (completed_at set); false → only not completed. */
  completed?: boolean
  /** true → OPEN TASKs with due_at < now (read-time derivation, ACT §3.2). */
  overdue?: boolean
  dueFrom?: Date
  dueTo?: Date
  search?: string
  page: number
  pageSize: number
}

export type ActivityOptionsFilters = {
  search?: string
  after: { name: string; id: string } | null
  limit: number
}

export type ActivityOptionRow = { id: string; name: string; sortKey: string }

/** Fields the service may write through `update`. */
export type ActivityPatch = Partial<
  Pick<
    NewCrmActivity,
    | "title"
    | "body"
    | "dueAt"
    | "assigneeId"
    | "completedAt"
    | "cancelledAt"
    | "outcome"
    | "followUpActivityId"
  >
>

// ── helpers ─────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

function searchCondition(search: string | undefined): SQL | undefined {
  if (!search) return undefined
  const pattern = `%${escapeLike(search)}%`
  return or(
    ilike(crmActivities.title, pattern),
    ilike(crmActivities.body, pattern)
  )
}

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(crmActivities.orgId, orgId), isNull(crmActivities.deletedAt))

/** OPEN = completed_at IS NULL AND cancelled_at IS NULL (ACT-D1, §3.1). */
const isOpen = and(
  isNull(crmActivities.completedAt),
  isNull(crmActivities.cancelledAt)
)

// ── factory ─────────────────────────────────────────────────────────────────

export function createActivityRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmActivity, "id" | "orgId">,
      tx?: Tx
    ): Promise<CrmActivity> {
      const [row] = await exec(tx)
        .insert(crmActivities)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Activity insert returned no row")
      return row
    },

    async findById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<CrmActivity | null> {
      const baseQuery = exec(tx)
        .select()
        .from(crmActivities)
        .where(and(alive(orgId), eq(crmActivities.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async list(
      orgId: string,
      filters: ActivityListFilters,
      tx?: Tx
    ): Promise<{ rows: CrmActivity[]; total: number }> {
      const search = searchCondition(filters.search)
      const now = new Date()
      const where = and(
        alive(orgId),
        filters.leadId ? eq(crmActivities.leadId, filters.leadId) : undefined,
        filters.opportunityId
          ? eq(crmActivities.opportunityId, filters.opportunityId)
          : undefined,
        filters.type ? eq(crmActivities.type, filters.type) : undefined,
        filters.assigneeId
          ? eq(crmActivities.assigneeId, filters.assigneeId)
          : undefined,
        filters.completed === true
          ? sql`${crmActivities.completedAt} IS NOT NULL`
          : filters.completed === false
            ? sql`${crmActivities.completedAt} IS NULL`
            : undefined,
        filters.overdue
          ? and(
              eq(crmActivities.type, "TASK"),
              isOpen,
              lt(crmActivities.dueAt, now)
            )
          : undefined,
        filters.dueFrom ? gte(crmActivities.dueAt, filters.dueFrom) : undefined,
        filters.dueTo ? lt(crmActivities.dueAt, filters.dueTo) : undefined,
        search
      )

      // Default sort created_at desc (timeline); when overdue / due-range
      // filters are used, sort due_at asc (overdue first, SPEC §6.2).
      const orderBy =
        filters.overdue || filters.dueFrom || filters.dueTo
          ? [asc(crmActivities.dueAt), asc(crmActivities.id)]
          : [desc(crmActivities.createdAt), desc(crmActivities.id)]

      const rows = await exec(tx)
        .select()
        .from(crmActivities)
        .where(where)
        .orderBy(...orderBy)
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(crmActivities)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listOptions(
      orgId: string,
      filters: ActivityOptionsFilters,
      tx?: Tx
    ): Promise<ActivityOptionRow[]> {
      const sortKey = sql<string>`lower(${crmActivities.title})`
      const search = searchCondition(filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${crmActivities.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: crmActivities.id, name: crmActivities.title, sortKey })
        .from(crmActivities)
        .where(and(alive(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(crmActivities.id))
        .limit(filters.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: ActivityPatch,
      tx?: Tx
    ): Promise<CrmActivity | null> {
      const [row] = await exec(tx)
        .update(crmActivities)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmActivities.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Soft-delete: sets `deleted_at`, never removes the row. Returns null
     * when the row is missing or already soft-deleted.
     */
    async softDelete(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<CrmActivity | null> {
      const [row] = await exec(tx)
        .update(crmActivities)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmActivities.id, id)))
        .returning()
      return row ?? null
    },
  }
}

export type ActivityRepository = ReturnType<typeof createActivityRepository>
