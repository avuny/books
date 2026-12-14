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
  hrChecklistTemplateItems,
  hrChecklistTemplates,
  type DB,
  type HrChecklistTemplate,
  type HrChecklistTemplateItem,
  type NewHrChecklistTemplate,
  type NewHrChecklistTemplateItem,
  type Tx,
} from "@avuny/db"
import type { ChecklistTemplateType } from "@avuny/contracts/onboarding"

export interface ChecklistTemplateListFilters {
  type?: ChecklistTemplateType
  isActive?: boolean
  search?: string
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type ChecklistTemplatePatch = Partial<
  Pick<
    NewHrChecklistTemplate,
    "nameEn" | "nameAr" | "descriptionEn" | "descriptionAr" | "isActive"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveTemplate = (orgId: string) =>
  and(eq(hrChecklistTemplates.orgId, orgId), isNull(hrChecklistTemplates.deletedAt))

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function templateSearchCondition(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`
  return sql`(${hrChecklistTemplates.nameEn} ILIKE ${pattern} OR ${hrChecklistTemplates.nameAr} ILIKE ${pattern})`
}

export function createChecklistTemplateRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrChecklistTemplate, "orgId">,
    tx?: Tx
  ): Promise<HrChecklistTemplate> {
    const [row] = await exec(tx)
      .insert(hrChecklistTemplates)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Checklist template insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrChecklistTemplate | null> {
    const query = exec(tx)
      .select()
      .from(hrChecklistTemplates)
      .where(and(aliveTemplate(orgId), eq(hrChecklistTemplates.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    filters: ChecklistTemplateListFilters,
    tx?: Tx
  ): Promise<{ rows: HrChecklistTemplate[]; total: number }> {
    const conditions: (SQL | undefined)[] = [aliveTemplate(orgId)]
    if (filters.type) {
      conditions.push(eq(hrChecklistTemplates.type, filters.type))
    }
    if (filters.isActive !== undefined) {
      conditions.push(eq(hrChecklistTemplates.isActive, filters.isActive))
    }
    if (filters.search) {
      conditions.push(templateSearchCondition(filters.search))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrChecklistTemplates.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrChecklistTemplates)
      .where(where)
      .orderBy(desc(hrChecklistTemplates.createdAt), desc(hrChecklistTemplates.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrChecklistTemplates)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: ChecklistTemplatePatch,
    tx?: Tx
  ): Promise<HrChecklistTemplate | null> {
    const [row] = await exec(tx)
      .update(hrChecklistTemplates)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(aliveTemplate(orgId), eq(hrChecklistTemplates.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrChecklistTemplate | null> {
    const [row] = await exec(tx)
      .update(hrChecklistTemplates)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(aliveTemplate(orgId), eq(hrChecklistTemplates.id, id)))
      .returning()
    return row ?? null
  }

  return { transaction, insert, findById, list, update, softDelete }
}

/* ------------------------------------------------- template items (nested) */

export interface ChecklistTemplateItemListFilters {
  page: number
  pageSize: number
}

export type ChecklistTemplateItemPatch = Partial<
  Pick<
    NewHrChecklistTemplateItem,
    | "titleEn"
    | "titleAr"
    | "ownerRole"
    | "dueOffsetDays"
    | "sortOrder"
    | "isRequired"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveItem = (orgId: string) =>
  and(
    eq(hrChecklistTemplateItems.orgId, orgId),
    isNull(hrChecklistTemplateItems.deletedAt)
  )

export function createChecklistTemplateItemRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrChecklistTemplateItem, "orgId">,
    tx?: Tx
  ): Promise<HrChecklistTemplateItem> {
    const [row] = await exec(tx)
      .insert(hrChecklistTemplateItems)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Checklist template item insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    templateId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrChecklistTemplateItem | null> {
    const query = exec(tx)
      .select()
      .from(hrChecklistTemplateItems)
      .where(
        and(
          aliveItem(orgId),
          eq(hrChecklistTemplateItems.templateId, templateId),
          eq(hrChecklistTemplateItems.id, id)
        )
      )
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  async function list(
    orgId: string,
    templateId: string,
    filters: ChecklistTemplateItemListFilters,
    tx?: Tx
  ): Promise<{ rows: HrChecklistTemplateItem[]; total: number }> {
    const where = and(
      aliveItem(orgId),
      eq(hrChecklistTemplateItems.templateId, templateId)
    )
    const rows = await exec(tx)
      .select()
      .from(hrChecklistTemplateItems)
      .where(where)
      .orderBy(
        asc(hrChecklistTemplateItems.sortOrder),
        asc(hrChecklistTemplateItems.id)
      )
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrChecklistTemplateItems)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  /**
   * Every alive item of a template, in snapshot order. Used by the
   * instance service to copy the template into instance items, and
   * to compute the instance due date (largest due offset).
   */
  async function listAllByTemplate(
    orgId: string,
    templateId: string,
    tx?: Tx
  ): Promise<HrChecklistTemplateItem[]> {
    return exec(tx)
      .select()
      .from(hrChecklistTemplateItems)
      .where(
        and(
          aliveItem(orgId),
          eq(hrChecklistTemplateItems.templateId, templateId)
        )
      )
      .orderBy(
        asc(hrChecklistTemplateItems.sortOrder),
        asc(hrChecklistTemplateItems.id)
      )
  }

  async function update(
    orgId: string,
    templateId: string,
    id: string,
    patch: ChecklistTemplateItemPatch,
    tx?: Tx
  ): Promise<HrChecklistTemplateItem | null> {
    const [row] = await exec(tx)
      .update(hrChecklistTemplateItems)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          aliveItem(orgId),
          eq(hrChecklistTemplateItems.templateId, templateId),
          eq(hrChecklistTemplateItems.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    templateId: string,
    id: string,
    tx?: Tx
  ): Promise<HrChecklistTemplateItem | null> {
    const [row] = await exec(tx)
      .update(hrChecklistTemplateItems)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveItem(orgId),
          eq(hrChecklistTemplateItems.templateId, templateId),
          eq(hrChecklistTemplateItems.id, id)
        )
      )
      .returning()
    return row ?? null
  }

  /**
   * Soft-delete every alive item of a template. Called in the same
   * transaction as the template soft-delete, so nested rows go
   * invisible with their parent.
   */
  async function softDeleteByTemplate(
    orgId: string,
    templateId: string,
    tx?: Tx
  ): Promise<number> {
    const rows = await exec(tx)
      .update(hrChecklistTemplateItems)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          aliveItem(orgId),
          eq(hrChecklistTemplateItems.templateId, templateId)
        )
      )
      .returning({ id: hrChecklistTemplateItems.id })
    return rows.length
  }

  /** Highest sortOrder of a template's alive items (null when empty). */
  async function findMaxSortOrder(
    orgId: string,
    templateId: string,
    tx?: Tx
  ): Promise<number | null> {
    const [row] = await exec(tx)
      .select({ max: sql<number | null>`max(${hrChecklistTemplateItems.sortOrder})` })
      .from(hrChecklistTemplateItems)
      .where(
        and(
          aliveItem(orgId),
          eq(hrChecklistTemplateItems.templateId, templateId)
        )
      )
    return row?.max ?? null
  }

  /** Item counts for one template (template DTO `itemCount`). */
  async function countByTemplate(
    orgId: string,
    templateId: string,
    tx?: Tx
  ): Promise<number> {
    const counts = await countByTemplateMany(orgId, [templateId], tx)
    return counts.get(templateId) ?? 0
  }

  /** Item counts for a page of templates in one query. */
  async function countByTemplateMany(
    orgId: string,
    templateIds: string[],
    tx?: Tx
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    if (templateIds.length === 0) return counts
    const rows = await exec(tx)
      .select({
        templateId: hrChecklistTemplateItems.templateId,
        count: sql<number>`count(*)::int`,
      })
      .from(hrChecklistTemplateItems)
      .where(
        and(
          aliveItem(orgId),
          sql`${hrChecklistTemplateItems.templateId} IN (${sql.join(
            templateIds.map((id) => sql`${id}`),
            sql`, `
          )})`
        )
      )
      .groupBy(hrChecklistTemplateItems.templateId)
    for (const row of rows) counts.set(row.templateId, row.count)
    return counts
  }

  return {
    transaction,
    insert,
    findById,
    list,
    listAllByTemplate,
    update,
    softDelete,
    softDeleteByTemplate,
    findMaxSortOrder,
    countByTemplate,
    countByTemplateMany,
  }
}
