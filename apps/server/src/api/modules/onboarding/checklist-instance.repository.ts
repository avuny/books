import {
  and,
  asc,
  desc,
  eq,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrAssetHandovers,
  hrChecklistInstanceItems,
  hrChecklistInstances,
  hrChecklistTemplates,
  type DB,
  type HrAssetHandover,
  type HrChecklistInstance,
  type HrChecklistInstanceItem,
  type NewHrAssetHandover,
  type NewHrChecklistInstance,
  type NewHrChecklistInstanceItem,
  type Tx,
} from "@avuny/db"
import type {
  AssetHandoverStatus,
  ChecklistInstanceItemStatus,
  ChecklistInstanceStatus,
  ChecklistTemplateType,
} from "@avuny/contracts/onboarding"

/* ------------------------------------------------------------ instances */

export interface ChecklistInstanceListFilters {
  employeeId?: string
  templateId?: string
  type?: ChecklistTemplateType
  status?: ChecklistInstanceStatus
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type ChecklistInstancePatch = Partial<
  Pick<
    NewHrChecklistInstance,
    "status" | "dueDate" | "notes" | "completedAt" | "completedBy"
  >
>

/**
 * An instance row with its template's type. The type lives on the
 * template row, not the instance row, so list/get join the template
 * (one join, no N+1) and filter by type there. `templateType` is null
 * only when the template row is gone — template delete is refused
 * while instances exist, so a live instance always has one.
 */
export interface ChecklistInstanceRow {
  instance: HrChecklistInstance
  templateType: ChecklistTemplateType | null
}

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveInstance = (orgId: string) =>
  and(eq(hrChecklistInstances.orgId, orgId), isNull(hrChecklistInstances.deletedAt))

export function createChecklistInstanceRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrChecklistInstance, "orgId">,
    tx?: Tx
  ): Promise<HrChecklistInstance> {
    const [row] = await exec(tx)
      .insert(hrChecklistInstances)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Checklist instance insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrChecklistInstance | null> {
    const query = exec(tx)
      .select()
      .from(hrChecklistInstances)
      .where(and(aliveInstance(orgId), eq(hrChecklistInstances.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /** Instance + template type for DTO rendering (get path). */
  async function findByIdWithType(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<ChecklistInstanceRow | null> {
    const [row] = await exec(tx)
      .select({
        instance: hrChecklistInstances,
        templateType: hrChecklistTemplates.type,
      })
      .from(hrChecklistInstances)
      .leftJoin(
        hrChecklistTemplates,
        and(
          eq(hrChecklistTemplates.id, hrChecklistInstances.templateId),
          eq(hrChecklistTemplates.orgId, orgId)
        )
      )
      .where(and(aliveInstance(orgId), eq(hrChecklistInstances.id, id)))
      .limit(1)
    if (!row) return null
    return {
      instance: row.instance,
      templateType: row.templateType as ChecklistTemplateType | null,
    }
  }

  async function list(
    orgId: string,
    filters: ChecklistInstanceListFilters,
    tx?: Tx
  ): Promise<{ rows: ChecklistInstanceRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveInstance(orgId)]
    if (filters.employeeId) {
      conditions.push(eq(hrChecklistInstances.employeeId, filters.employeeId))
    }
    if (filters.templateId) {
      conditions.push(eq(hrChecklistInstances.templateId, filters.templateId))
    }
    if (filters.status) {
      conditions.push(eq(hrChecklistInstances.status, filters.status))
    }
    if (filters.type) {
      conditions.push(eq(hrChecklistTemplates.type, filters.type))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrChecklistInstances.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    // The join never duplicates rows (template id is unique), so the
    // count over the same join matches the page.
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrChecklistInstances)
      .leftJoin(
        hrChecklistTemplates,
        and(
          eq(hrChecklistTemplates.id, hrChecklistInstances.templateId),
          eq(hrChecklistTemplates.orgId, orgId)
        )
      )
      .where(where)
    const rows = await exec(tx)
      .select({
        instance: hrChecklistInstances,
        templateType: hrChecklistTemplates.type,
      })
      .from(hrChecklistInstances)
      .leftJoin(
        hrChecklistTemplates,
        and(
          eq(hrChecklistTemplates.id, hrChecklistInstances.templateId),
          eq(hrChecklistTemplates.orgId, orgId)
        )
      )
      .where(where)
      .orderBy(desc(hrChecklistInstances.createdAt), desc(hrChecklistInstances.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    return {
      rows: rows.map((r) => ({
        instance: r.instance,
        templateType: r.templateType as ChecklistTemplateType | null,
      })),
      total: counted?.count ?? 0,
    }
  }

  async function update(
    orgId: string,
    id: string,
    patch: ChecklistInstancePatch,
    tx?: Tx
  ): Promise<HrChecklistInstance | null> {
    const [row] = await exec(tx)
      .update(hrChecklistInstances)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveInstance(orgId), eq(hrChecklistInstances.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrChecklistInstance | null> {
    const [row] = await exec(tx)
      .update(hrChecklistInstances)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveInstance(orgId), eq(hrChecklistInstances.id, id)))
      .returning()
    return row ?? null
  }

  /**
   * The open (NOT_STARTED / IN_PROGRESS) instance for one
   * template+employee, if any. Enforces the one-open-instance rule
   * (HR_CHECKLIST_INSTANCE_DUPLICATE) — the duplicate check is the
   * idempotency of instance creation.
   */
  async function findOpenByTemplateAndEmployee(
    orgId: string,
    templateId: string,
    employeeId: string,
    tx?: Tx
  ): Promise<HrChecklistInstance | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrChecklistInstances)
      .where(
        and(
          aliveInstance(orgId),
          eq(hrChecklistInstances.templateId, templateId),
          eq(hrChecklistInstances.employeeId, employeeId),
          sql`${hrChecklistInstances.status} IN ('NOT_STARTED', 'IN_PROGRESS')`
        )
      )
      .limit(1)
    return row ?? null
  }

  /** How many live instances does this template have (delete blocker). */
  async function countInstances(
    orgId: string,
    templateId: string,
    tx?: Tx
  ): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrChecklistInstances)
      .where(
        and(
          aliveInstance(orgId),
          eq(hrChecklistInstances.templateId, templateId)
        )
      )
    return counted?.count ?? 0
  }

  /** How many live instances are open (canDisable blocker, D-ONB-15). */
  async function countOpen(orgId: string, tx?: Tx): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrChecklistInstances)
      .where(
        and(
          aliveInstance(orgId),
          sql`${hrChecklistInstances.status} IN ('NOT_STARTED', 'IN_PROGRESS')`
        )
      )
    return counted?.count ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    findByIdWithType,
    list,
    update,
    softDelete,
    findOpenByTemplateAndEmployee,
    countInstances,
    countOpen,
  }
}

/* ------------------------------------------------------- instance items */

export interface ChecklistInstanceItemListFilters {
  status?: ChecklistInstanceItemStatus
  assigneeUserId?: string
  page: number
  pageSize: number
}

export type ChecklistInstanceItemPatch = Partial<
  Pick<
    NewHrChecklistInstanceItem,
    "status" | "note" | "completedBy" | "completedAt"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveInstanceItem = (orgId: string) =>
  and(
    eq(hrChecklistInstanceItems.orgId, orgId),
    isNull(hrChecklistInstanceItems.deletedAt)
  )

export interface ChecklistInstanceItemCounts {
  total: number
  completed: number
  skipped: number
}

export interface MyChecklistTaskFilters {
  /** The actor: items assigned to them. */
  assigneeUserId: string
  /**
   * The actor's employee id, if any: EMPLOYEE-owned items of their
   * own instance are theirs too (D-ONB-10). Null when the actor has
   * no linked employee — the assignee branch still applies.
   */
  employeeId: string | null
  status?: ChecklistInstanceItemStatus
  page: number
  pageSize: number
}

/** One my-tasks row: the item plus its instance's context. */
export interface MyChecklistTaskRow {
  item: HrChecklistInstanceItem
  templateId: string
  employeeId: string
  instanceStatus: ChecklistInstanceStatus
}

export function createChecklistInstanceItemRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrChecklistInstanceItem, "orgId">,
    tx?: Tx
  ): Promise<HrChecklistInstanceItem> {
    const [row] = await exec(tx)
      .insert(hrChecklistInstanceItems)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Checklist instance item insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    instanceId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrChecklistInstanceItem | null> {
    const query = exec(tx)
      .select()
      .from(hrChecklistInstanceItems)
      .where(
        and(
          aliveInstanceItem(orgId),
          eq(hrChecklistInstanceItems.instanceId, instanceId),
          eq(hrChecklistInstanceItems.id, id)
        )
      )
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    instanceId: string,
    filters: ChecklistInstanceItemListFilters,
    tx?: Tx
  ): Promise<{ rows: HrChecklistInstanceItem[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      aliveInstanceItem(orgId),
      eq(hrChecklistInstanceItems.instanceId, instanceId),
    ]
    if (filters.status) {
      conditions.push(eq(hrChecklistInstanceItems.status, filters.status))
    }
    if (filters.assigneeUserId) {
      conditions.push(
        eq(hrChecklistInstanceItems.assigneeUserId, filters.assigneeUserId)
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrChecklistInstanceItems)
      .where(where)
      .orderBy(
        asc(hrChecklistInstanceItems.sortOrder),
        asc(hrChecklistInstanceItems.id)
      )
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrChecklistInstanceItems)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    instanceId: string,
    id: string,
    patch: ChecklistInstanceItemPatch,
    tx?: Tx
  ): Promise<HrChecklistInstanceItem | null> {
    const [row] = await exec(tx)
      .update(hrChecklistInstanceItems)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          aliveInstanceItem(orgId),
          eq(hrChecklistInstanceItems.instanceId, instanceId),
          eq(hrChecklistInstanceItems.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    instanceId: string,
    id: string,
    tx?: Tx
  ): Promise<HrChecklistInstanceItem | null> {
    const [row] = await exec(tx)
      .update(hrChecklistInstanceItems)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveInstanceItem(orgId),
          eq(hrChecklistInstanceItems.instanceId, instanceId),
          eq(hrChecklistInstanceItems.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  /**
   * Soft-delete every alive item of an instance. Called in the same
   * transaction as the instance soft-delete, so nested rows go
   * invisible with their parent.
   */
  async function softDeleteByInstance(
    orgId: string,
    instanceId: string,
    tx?: Tx
  ): Promise<number> {
    const rows = await exec(tx)
      .update(hrChecklistInstanceItems)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveInstanceItem(orgId),
          eq(hrChecklistInstanceItems.instanceId, instanceId)
        )
      )
      .returning({ id: hrChecklistInstanceItems.id })
    return rows.length
  }

  /** total / completed / skipped counts for one instance (DTO fields). */
  async function countByInstance(
    orgId: string,
    instanceId: string,
    tx?: Tx
  ): Promise<ChecklistInstanceItemCounts> {
    const counts = await countByInstanceMany(orgId, [instanceId], tx)
    return (
      counts.get(instanceId) ?? { total: 0, completed: 0, skipped: 0 }
    )
  }

  /** Counts for a page of instances in one query. */
  async function countByInstanceMany(
    orgId: string,
    instanceIds: string[],
    tx?: Tx
  ): Promise<Map<string, ChecklistInstanceItemCounts>> {
    const counts = new Map<string, ChecklistInstanceItemCounts>()
    if (instanceIds.length === 0) return counts
    const rows = await exec(tx)
      .select({
        instanceId: hrChecklistInstanceItems.instanceId,
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) FILTER (WHERE ${hrChecklistInstanceItems.status} = 'COMPLETED')::int`,
        skipped: sql<number>`count(*) FILTER (WHERE ${hrChecklistInstanceItems.status} = 'SKIPPED')::int`,
      })
      .from(hrChecklistInstanceItems)
      .where(
        and(
          aliveInstanceItem(orgId),
          sql`${hrChecklistInstanceItems.instanceId} IN (${sql.join(
            instanceIds.map((id) => sql`${id}`),
            sql`, `
          )})`
        )
      )
      .groupBy(hrChecklistInstanceItems.instanceId)
    for (const row of rows) {
      counts.set(row.instanceId, {
        total: row.total,
        completed: row.completed,
        skipped: row.skipped,
      })
    }
    return counts
  }

  /**
   * My tasks (D-ONB-10): items assigned to the actor, plus items
   * whose owner role is EMPLOYEE on an instance that belongs to the
   * actor's employee. Items of soft-deleted instances never appear
   * (inner join on the alive instance).
   */
  async function listMyTasks(
    orgId: string,
    filters: MyChecklistTaskFilters,
    tx?: Tx
  ): Promise<{ rows: MyChecklistTaskRow[]; total: number }> {
    const mine = filters.employeeId
      ? or(
          eq(
            hrChecklistInstanceItems.assigneeUserId,
            filters.assigneeUserId
          ),
          and(
            eq(hrChecklistInstanceItems.ownerRole, "EMPLOYEE"),
            eq(hrChecklistInstances.employeeId, filters.employeeId)
          )
        )
      : eq(hrChecklistInstanceItems.assigneeUserId, filters.assigneeUserId)
    const conditions: (SQL | undefined)[] = [
      aliveInstanceItem(orgId),
      aliveInstance(orgId),
      mine,
    ]
    if (filters.status) {
      conditions.push(eq(hrChecklistInstanceItems.status, filters.status))
    }
    const where = and(...conditions)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrChecklistInstanceItems)
      .innerJoin(
        hrChecklistInstances,
        and(
          eq(hrChecklistInstances.id, hrChecklistInstanceItems.instanceId),
          eq(hrChecklistInstances.orgId, orgId)
        )
      )
      .where(where)
    const rows = await exec(tx)
      .select({
        item: hrChecklistInstanceItems,
        templateId: hrChecklistInstances.templateId,
        employeeId: hrChecklistInstances.employeeId,
        instanceStatus: hrChecklistInstances.status,
      })
      .from(hrChecklistInstanceItems)
      .innerJoin(
        hrChecklistInstances,
        and(
          eq(hrChecklistInstances.id, hrChecklistInstanceItems.instanceId),
          eq(hrChecklistInstances.orgId, orgId)
        )
      )
      .where(where)
      .orderBy(
        desc(hrChecklistInstanceItems.createdAt),
        desc(hrChecklistInstanceItems.id)
      )
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    return {
      rows: rows.map((r) => ({
        item: r.item,
        templateId: r.templateId,
        employeeId: r.employeeId,
        instanceStatus: r.instanceStatus as ChecklistInstanceStatus,
      })),
      total: counted?.count ?? 0,
    }
  }

  return {
    transaction,
    insert,
    findById,
    list,
    update,
    softDelete,
    softDeleteByInstance,
    countByInstance,
    countByInstanceMany,
    listMyTasks,
  }
}

/* --------------------------------------------------------- asset handovers */

export interface AssetHandoverListFilters {
  status?: AssetHandoverStatus
  page: number
  pageSize: number
}

export type AssetHandoverPatch = Partial<
  Pick<NewHrAssetHandover, "status" | "handedBy" | "handedAt" | "note">
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveHandover = (orgId: string) =>
  and(eq(hrAssetHandovers.orgId, orgId), isNull(hrAssetHandovers.deletedAt))

export function createAssetHandoverRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrAssetHandover, "orgId">,
    tx?: Tx
  ): Promise<HrAssetHandover> {
    const [row] = await exec(tx)
      .insert(hrAssetHandovers)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Asset handover insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    instanceId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrAssetHandover | null> {
    const query = exec(tx)
      .select()
      .from(hrAssetHandovers)
      .where(
        and(
          aliveHandover(orgId),
          eq(hrAssetHandovers.instanceId, instanceId),
          eq(hrAssetHandovers.id, id)
        )
      )
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    instanceId: string,
    filters: AssetHandoverListFilters,
    tx?: Tx
  ): Promise<{ rows: HrAssetHandover[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      aliveHandover(orgId),
      eq(hrAssetHandovers.instanceId, instanceId),
    ]
    if (filters.status) {
      conditions.push(eq(hrAssetHandovers.status, filters.status))
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrAssetHandovers)
      .where(where)
      .orderBy(desc(hrAssetHandovers.createdAt), desc(hrAssetHandovers.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrAssetHandovers)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    instanceId: string,
    id: string,
    patch: AssetHandoverPatch,
    tx?: Tx
  ): Promise<HrAssetHandover | null> {
    const [row] = await exec(tx)
      .update(hrAssetHandovers)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          aliveHandover(orgId),
          eq(hrAssetHandovers.instanceId, instanceId),
          eq(hrAssetHandovers.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    instanceId: string,
    id: string,
    tx?: Tx
  ): Promise<HrAssetHandover | null> {
    const [row] = await exec(tx)
      .update(hrAssetHandovers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveHandover(orgId),
          eq(hrAssetHandovers.instanceId, instanceId),
          eq(hrAssetHandovers.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  /**
   * Soft-delete every alive handover of an instance. Called in the
   * same transaction as the instance soft-delete, so nested rows go
   * invisible with their parent.
   */
  async function softDeleteByInstance(
    orgId: string,
    instanceId: string,
    tx?: Tx
  ): Promise<number> {
    const rows = await exec(tx)
      .update(hrAssetHandovers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveHandover(orgId),
          eq(hrAssetHandovers.instanceId, instanceId)
        )
      )
      .returning({ id: hrAssetHandovers.id })
    return rows.length
  }

  return {
    transaction,
    insert,
    findById,
    list,
    update,
    softDelete,
    softDeleteByInstance,
  }
}
