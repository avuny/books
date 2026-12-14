import { and, asc, eq, gte, inArray, notInArray, sql } from "@avuny/db"
import {
  siteBlocks,
  siteMatrixRows,
  sitePages,
  siteSettings,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  SiteSettingsDocumentSchema,
  PLATFORM_AUDIT_ACTIONS,
  SITE_BLOCK_DEFAULTS,
  SiteErrorCode as Code,
  isSiteBlockType,
  parseSiteBlockData,
  type CreateSiteBlock,
  type CreateSitePage,
  type PutSiteMatrix,
  type PutSiteSettings,
  type ReorderSiteBlocks,
  type SiteBlockDto,
  type SiteMatrixRowDto,
  type SitePageDetail,
  type SitePageSummary,
  type SiteSettingsDto,
  type UpdateSiteBlock,
  type UpdateSitePage,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Landing content service (A8-01c-2). Pages, their typed blocks, the global settings document and the
 * matrix rows are edited here; publishing is A8-03.
 *
 * Two rules hold throughout:
 *
 * - A block's `data` is validated against its type's schema on every write, so an unknown type or a
 *   field the type does not have is refused at the door rather than reaching a build (LR5, LR6).
 * - Every mutation writes an audit row with the before and after it changed, because the content is
 *   public and the history is the only way to explain a change after the fact.
 */

type SiteResult<T> = Result<T, Code>

/** Offset used to move rows out of the way inside a unique `(page_id, position)` index. */
const ORDER_SHIFT = 1_000_000

const toBlockDto = (row: typeof siteBlocks.$inferSelect): SiteBlockDto => ({
  id: row.id,
  pageId: row.pageId,
  position: row.position,
  type: row.type,
  data: row.data,
  isVisible: row.isVisible,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})

const toSummary = (
  row: typeof sitePages.$inferSelect,
  blockCount: number
): SitePageSummary => ({
  id: row.id,
  key: row.key,
  status: row.status,
  slug: row.slug,
  seo: row.seo ?? null,
  blockCount,
  updatedAt: row.updatedAt.toISOString(),
})

async function loadPage(
  db: DB,
  pageId: string
): Promise<typeof sitePages.$inferSelect | null> {
  const [row] = await db.select().from(sitePages).where(eq(sitePages.id, pageId))
  return row ?? null
}

export async function listSitePages(db: DB): Promise<SitePageSummary[]> {
  const pages = await db.select().from(sitePages).orderBy(asc(sitePages.key))
  const counts = await db
    .select({ pageId: siteBlocks.pageId, count: sql<number>`count(*)::int` })
    .from(siteBlocks)
    .groupBy(siteBlocks.pageId)
  const byPage = new Map(counts.map((c) => [c.pageId, c.count]))
  return pages.map((page) => toSummary(page, byPage.get(page.id) ?? 0))
}

export async function getSitePage(
  db: DB,
  pageId: string
): Promise<SiteResult<SitePageDetail>> {
  const page = await loadPage(db, pageId)
  if (!page) return fail({ error: Code.PAGE_NOT_FOUND, msg: "No such page" })
  const blocks = await db
    .select()
    .from(siteBlocks)
    .where(eq(siteBlocks.pageId, pageId))
    .orderBy(asc(siteBlocks.position))
  return ok({
    data: { ...toSummary(page, blocks.length), blocks: blocks.map(toBlockDto) },
  })
}

export async function createSitePage(
  db: DB,
  admin: PlatformAdmin,
  input: CreateSitePage,
  ctx: RequestContext
): Promise<SiteResult<SitePageSummary>> {
  const [taken] = await db
    .select({ id: sitePages.id })
    .from(sitePages)
    .where(eq(sitePages.key, input.key))
  if (taken)
    return fail({
      error: Code.PAGE_KEY_TAKEN,
      msg: `A page with the key "${input.key}" already exists`,
    })
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(sitePages)
      .values({
        key: input.key,
        slug: input.slug,
        seo: input.seo ?? null,
      })
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_PAGE_CREATED,
      resource: "platform-site",
      resourceId: input.key,
      before: undefined,
      after: { key: input.key, slug: input.slug, status: row!.status },
      ipAddress: ctx.ipAddress,
    })
    return row!
  })
  return ok({ data: toSummary(id, 0) })
}

export async function updateSitePage(
  db: DB,
  admin: PlatformAdmin,
  pageId: string,
  input: UpdateSitePage,
  ctx: RequestContext
): Promise<SiteResult<SitePageSummary>> {
  const page = await loadPage(db, pageId)
  if (!page) return fail({ error: Code.PAGE_NOT_FOUND, msg: "No such page" })
  const next = {
    slug: input.slug ?? page.slug,
    seo: input.seo === undefined ? page.seo : input.seo,
    status: input.status ?? page.status,
  }
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(sitePages)
      .set({ ...next, updatedAt: new Date() })
      .where(eq(sitePages.id, pageId))
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_PAGE_UPDATED,
      resource: "platform-site",
      resourceId: page.key,
      before: { slug: page.slug, seo: page.seo, status: page.status },
      after: next,
      ipAddress: ctx.ipAddress,
    })
    return row!
  })
  const counted = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(siteBlocks)
    .where(eq(siteBlocks.pageId, pageId))
  return ok({ data: toSummary(updated, counted[0]?.count ?? 0) })
}

export async function createSiteBlock(
  db: DB,
  admin: PlatformAdmin,
  pageId: string,
  input: CreateSiteBlock,
  ctx: RequestContext
): Promise<SiteResult<SiteBlockDto>> {
  const page = await loadPage(db, pageId)
  if (!page) return fail({ error: Code.PAGE_NOT_FOUND, msg: "No such page" })
  if (!isSiteBlockType(input.type))
    return fail({
      error: Code.BLOCK_TYPE_UNKNOWN,
      msg: `"${input.type}" is not a block type`,
    })
  const data = input.data ?? SITE_BLOCK_DEFAULTS[input.type]
  const parsed = parseSiteBlockData(input.type, data)
  if (!parsed.ok)
    return fail({ error: Code.BLOCK_DATA_INVALID, msg: parsed.issues.join("; ") })

  const created = await db.transaction(async (tx) => {
    let position = input.position
    if (position === undefined) {
      const highest = await tx
        .select({
          max: sql<number>`coalesce(max(${siteBlocks.position}), -1)::int`,
        })
        .from(siteBlocks)
        .where(eq(siteBlocks.pageId, pageId))
      position = (highest[0]?.max ?? -1) + 1
    } else {
      // Insert at an index: make room by shifting the blocks at or after it down one. Two passes,
      // because `(page_id, position)` is unique and a single UPDATE would collide, and by a positive
      // offset rather than into negative numbers, because `position >= 0` is a check constraint.
      await tx
        .update(siteBlocks)
        .set({ position: sql`${siteBlocks.position} + ${ORDER_SHIFT}` })
        .where(
          and(
            eq(siteBlocks.pageId, pageId),
            gte(siteBlocks.position, position)
          )
        )
      await tx
        .update(siteBlocks)
        .set({ position: sql`${siteBlocks.position} - ${ORDER_SHIFT} + 1` })
        .where(
          and(
            eq(siteBlocks.pageId, pageId),
            gte(siteBlocks.position, position + ORDER_SHIFT)
          )
        )
    }
    const blockPosition = position
    const [row] = await tx
      .insert(siteBlocks)
      .values({
        pageId,
        position: blockPosition,
        type: input.type,
        data: parsed.data as Record<string, unknown>,
      })
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_CREATED,
      resource: "platform-site",
      resourceId: page.key,
      before: undefined,
      after: { blockId: row!.id, type: row!.type, position: row!.position },
      ipAddress: ctx.ipAddress,
    })
    return row!
  })
  return ok({ data: toBlockDto(created) })
}

async function loadBlock(
  db: DB,
  pageId: string,
  blockId: string
): Promise<typeof siteBlocks.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(siteBlocks)
    .where(and(eq(siteBlocks.id, blockId), eq(siteBlocks.pageId, pageId)))
  return row ?? null
}

export async function updateSiteBlock(
  db: DB,
  admin: PlatformAdmin,
  pageId: string,
  blockId: string,
  input: UpdateSiteBlock,
  ctx: RequestContext
): Promise<SiteResult<SiteBlockDto>> {
  const page = await loadPage(db, pageId)
  if (!page) return fail({ error: Code.PAGE_NOT_FOUND, msg: "No such page" })
  const block = await loadBlock(db, pageId, blockId)
  if (!block) return fail({ error: Code.BLOCK_NOT_FOUND, msg: "No such block" })

  let data = block.data
  if (input.data !== undefined) {
    const parsed = parseSiteBlockData(block.type, input.data)
    if (!parsed.ok)
      return fail({ error: Code.BLOCK_DATA_INVALID, msg: parsed.issues.join("; ") })
    data = parsed.data as Record<string, unknown>
  }
  const isVisible = input.isVisible ?? block.isVisible

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(siteBlocks)
      .set({ data, isVisible, updatedAt: new Date() })
      .where(eq(siteBlocks.id, blockId))
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_UPDATED,
      resource: "platform-site",
      resourceId: page.key,
      before: { blockId, data: block.data, isVisible: block.isVisible },
      after: { blockId, data, isVisible },
      ipAddress: ctx.ipAddress,
    })
    return row!
  })
  return ok({ data: toBlockDto(updated) })
}

export async function deleteSiteBlock(
  db: DB,
  admin: PlatformAdmin,
  pageId: string,
  blockId: string,
  ctx: RequestContext
): Promise<SiteResult<{ id: string }>> {
  const page = await loadPage(db, pageId)
  if (!page) return fail({ error: Code.PAGE_NOT_FOUND, msg: "No such page" })
  const block = await loadBlock(db, pageId, blockId)
  if (!block) return fail({ error: Code.BLOCK_NOT_FOUND, msg: "No such block" })
  await db.transaction(async (tx) => {
    await tx.delete(siteBlocks).where(eq(siteBlocks.id, blockId))
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_DELETED,
      resource: "platform-site",
      resourceId: page.key,
      before: { blockId, type: block.type, position: block.position },
      after: undefined,
      ipAddress: ctx.ipAddress,
    })
  })
  return ok({ data: { id: blockId } })
}

/**
 * Rewrite the whole block order for one page. The request has to name every block of the page, so a
 * reorder cannot silently drop one, and positions are written in two passes because `(page_id,
 * position)` is unique: the first pass moves every row out of the target range.
 */
export async function reorderSiteBlocks(
  db: DB,
  admin: PlatformAdmin,
  pageId: string,
  input: ReorderSiteBlocks,
  ctx: RequestContext
): Promise<SiteResult<SiteBlockDto[]>> {
  const page = await loadPage(db, pageId)
  if (!page) return fail({ error: Code.PAGE_NOT_FOUND, msg: "No such page" })
  const existing = await db
    .select({ id: siteBlocks.id })
    .from(siteBlocks)
    .where(eq(siteBlocks.pageId, pageId))
    .orderBy(asc(siteBlocks.position))
  const known = new Set(existing.map((b) => b.id))
  const requested = new Set(input.blockIds)
  if (
    requested.size !== input.blockIds.length ||
    requested.size !== known.size ||
    [...requested].some((id) => !known.has(id))
  )
    return fail({
      error: Code.BLOCK_NOT_FOUND,
      msg: "The order must list every block of the page exactly once",
    })

  const rows = await db.transaction(async (tx) => {
    // Move every block out of the target range first, then write the requested order: one statement
    // each, and a positive offset because `position >= 0` is a check constraint.
    await tx
      .update(siteBlocks)
      .set({ position: sql`${siteBlocks.position} + ${ORDER_SHIFT}` })
      .where(eq(siteBlocks.pageId, pageId))
    for (const [index, id] of input.blockIds.entries())
      await tx
        .update(siteBlocks)
        .set({ position: index, updatedAt: new Date() })
        .where(eq(siteBlocks.id, id))
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_BLOCKS_REORDERED,
      resource: "platform-site",
      resourceId: page.key,
      before: { order: existing.map((b) => b.id) },
      after: { order: input.blockIds },
      ipAddress: ctx.ipAddress,
    })
    return tx
      .select()
      .from(siteBlocks)
      .where(eq(siteBlocks.pageId, pageId))
      .orderBy(asc(siteBlocks.position))
  })
  return ok({ data: rows.map(toBlockDto) })
}

/**
 * A settings row is jsonb, so a stored document is parsed against the typed contract on the way out:
 * a document written before the contract, or by hand, is not returned as if it were valid.
 */
const toSettingsDto = (row: {
  key: string
  data: unknown
  updatedAt: Date
}): SiteSettingsDto | null => {
  const parsed = SiteSettingsDocumentSchema.safeParse(row.data)
  return parsed.success
    ? { key: row.key, data: parsed.data, updatedAt: row.updatedAt.toISOString() }
    : null
}

export async function getSiteSettings(db: DB): Promise<SiteSettingsDto[]> {
  const rows = await db
    .select()
    .from(siteSettings)
    .orderBy(asc(siteSettings.key))
  return rows.flatMap((row) => {
    const dto = toSettingsDto(row)
    return dto ? [dto] : []
  })
}

export async function putSiteSettings(
  db: DB,
  admin: PlatformAdmin,
  key: string,
  input: PutSiteSettings,
  ctx: RequestContext
): Promise<SiteResult<SiteSettingsDto>> {
  const [before] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, key))
  const row = await db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(siteSettings)
      .values({ key, data: input.data })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: { data: input.data, updatedAt: new Date() },
      })
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_SETTINGS_UPDATED,
      resource: "platform-site",
      resourceId: `settings:${key}`,
      before: before ? { data: before.data } : undefined,
      after: { data: input.data },
      ipAddress: ctx.ipAddress,
    })
    return saved!
  })
  const dto = toSettingsDto(row)
  return dto
    ? ok({ data: dto })
    : fail({
        error: Code.SETTINGS_NOT_FOUND,
        msg: "The saved document does not match the settings schema",
      })
}

export async function listSiteMatrix(db: DB): Promise<SiteMatrixRowDto[]> {
  const rows = await db
    .select()
    .from(siteMatrixRows)
    .orderBy(asc(siteMatrixRows.group), asc(siteMatrixRows.position))
  return rows.map((row) => ({
    id: row.id,
    catalogKey: row.catalogKey,
    group: row.group,
    position: row.position,
    isPublic: row.isPublic,
  }))
}

/**
 * Replace the matrix with the given rows, in display order. Rows are matched by `catalog_key`, so a
 * reorder keeps each row's id, and a row the request leaves out is deleted. `position` is the index in
 * the request, which is why the input has no position field.
 */
export async function putSiteMatrix(
  db: DB,
  admin: PlatformAdmin,
  input: PutSiteMatrix,
  ctx: RequestContext
): Promise<SiteResult<SiteMatrixRowDto[]>> {
  const keys = input.rows.map((row) => row.catalogKey)
  const duplicate = keys.find((key, index) => keys.indexOf(key) !== index)
  if (duplicate)
    return fail({
      error: Code.MATRIX_KEY_DUPLICATE,
      msg: `"${duplicate}" appears more than once`,
    })

  const before = await db.select().from(siteMatrixRows)
  const rows = await db.transaction(async (tx) => {
    if (keys.length === 0) await tx.delete(siteMatrixRows)
    else
      await tx
        .delete(siteMatrixRows)
        .where(notInArray(siteMatrixRows.catalogKey, keys))
    for (const [index, row] of input.rows.entries())
      await tx
        .insert(siteMatrixRows)
        .values({
          catalogKey: row.catalogKey,
          group: row.group,
          position: index,
          isPublic: row.isPublic,
        })
        .onConflictDoUpdate({
          target: siteMatrixRows.catalogKey,
          set: {
            group: row.group,
            position: index,
            isPublic: row.isPublic,
            updatedAt: new Date(),
          },
        })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_MATRIX_UPDATED,
      resource: "platform-site",
      resourceId: "matrix",
      before: {
        rows: before.map((row) => ({
          catalogKey: row.catalogKey,
          group: row.group,
          position: row.position,
          isPublic: row.isPublic,
        })),
      },
      after: { rows: input.rows },
      ipAddress: ctx.ipAddress,
    })
    return tx
      .select()
      .from(siteMatrixRows)
      .orderBy(asc(siteMatrixRows.position))
  })
  return ok({
    data: rows.map((row) => ({
      id: row.id,
      catalogKey: row.catalogKey,
      group: row.group,
      position: row.position,
      isPublic: row.isPublic,
    })),
  })
}

/** Exposed for the routes' page-exists check without loading the whole detail. */
export async function sitePageExists(db: DB, pageId: string): Promise<boolean> {
  const rows = await db
    .select({ id: sitePages.id })
    .from(sitePages)
    .where(inArray(sitePages.id, [pageId]))
  return rows.length > 0
}
