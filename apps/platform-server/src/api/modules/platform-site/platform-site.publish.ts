import { and, asc, desc, eq, inArray } from "@avuny/db"
import {
  catalogFeatures,
  catalogLimits,
  catalogModules,
  planEntitlements,
  planMarketing,
  planPrices,
  planVersions,
  plans,
  siteBlocks,
  siteContentVersions,
  siteMatrixRows,
  siteMedia,
  sitePages,
  siteSettings,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  SiteErrorCode as Code,
  validateSiteCandidate,
  type LocalizedText,
  type SitePublishCandidate,
  type SitePublishCheck,
  type SitePublishRequest,
  type SitePublishResult,
  type SiteRollbackRequest,
  type SiteVersionSummary,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"
import {
  buildSiteSnapshot,
  type BuildSnapshotInput,
  type SnapshotPlanPrice,
} from "./site-snapshot.js"

/**
 * Publish, rollback and the version list (A8-03 steps 2 and 4).
 *
 * Publishing reads the live draft rows, assembles one resolved document, validates it, hashes it and
 * writes it as an immutable row: the previous published row is archived, never edited. Rollback
 * copies an earlier snapshot into a new published row, so the history stays linear and the public
 * version endpoint never has to look backwards.
 *
 * `publishSite` is also the entry point LR7 uses: a plan publish re-runs the same assembly so the
 * pricing section cannot lag the plan tables.
 */

type SiteResult<T> = Result<T, Code>

type VersionRow = typeof siteContentVersions.$inferSelect

/** How many versions the history endpoint returns. The snapshot rows are large, so this is a page. */
const VERSION_LIST_LIMIT = 50

const toVersionSummary = (row: VersionRow): SiteVersionSummary => ({
  id: row.id,
  status: row.status,
  contentHash: row.contentHash,
  publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
  publishedBy: row.publishedBy,
  reason: row.reason,
  createdAt: row.createdAt.toISOString(),
})

/**
 * A second publish or rollback racing the first trips the one-published index. Only that index counts:
 * a bare `23505` would also absorb an unrelated unique violation from the same transaction and report
 * it as a race.
 */
const isPublishConflict = (error: unknown): boolean =>
  error instanceof Error &&
  error.message.includes("site_content_versions_one_published_uidx")

const loadPublishedVersion = async (db: DB): Promise<VersionRow | null> => {
  const [row] = await db
    .select()
    .from(siteContentVersions)
    .where(eq(siteContentVersions.status, "published"))
  return row ?? null
}

/** Every `mediaId` a block's data points at, so the snapshot carries no orphan uploads. */
const collectMediaIds = (value: unknown, found: Set<string>): void => {
  if (Array.isArray(value)) {
    for (const item of value) collectMediaIds(item, found)
    return
  }
  if (typeof value === "object" && value !== null)
    for (const [key, item] of Object.entries(value)) {
      if (key === "mediaId" && typeof item === "string") found.add(item)
      else collectMediaIds(item, found)
    }
}

export interface SiteAssembly {
  /** What the landing rules check. */
  candidate: SitePublishCandidate
  /** What the snapshot is built from once the rules pass. */
  snapshotInput: BuildSnapshotInput
}

/**
 * Read the draft and the published plan data into one candidate document. Read-only: publishing is
 * the only thing that writes, so a refused publish leaves no trace.
 */
export async function assembleSiteCandidate(db: DB): Promise<SiteAssembly> {
  const [pageRows, blockRows, settingsRows, matrixRows] = await Promise.all([
    db.select().from(sitePages).orderBy(asc(sitePages.key)),
    db.select().from(siteBlocks).orderBy(asc(siteBlocks.position)),
    db.select().from(siteSettings).orderBy(asc(siteSettings.key)),
    db.select().from(siteMatrixRows).orderBy(asc(siteMatrixRows.position)),
  ])

  const blocksByPage = new Map<string, (typeof siteBlocks.$inferSelect)[]>()
  for (const block of blockRows) {
    const list = blocksByPage.get(block.pageId) ?? []
    list.push(block)
    blocksByPage.set(block.pageId, list)
  }

  const mediaIds = new Set<string>()
  for (const block of blockRows) collectMediaIds(block.data, mediaIds)
  const mediaRows =
    mediaIds.size === 0
      ? []
      : await db
          .select()
          .from(siteMedia)
          .where(inArray(siteMedia.id, [...mediaIds]))
          .orderBy(asc(siteMedia.id))

  const [moduleRows, featureRows, limitRows] = await Promise.all([
    db
      .select({ key: catalogModules.key, label: catalogModules.label })
      .from(catalogModules)
      .where(eq(catalogModules.isActive, true)),
    db
      .select({ key: catalogFeatures.key, label: catalogFeatures.label })
      .from(catalogFeatures)
      .where(eq(catalogFeatures.isActive, true)),
    db
      .select({ key: catalogLimits.key, label: catalogLimits.label })
      .from(catalogLimits)
      .where(eq(catalogLimits.isActive, true)),
  ])

  const catalogLabels = new Map<string, LocalizedText>()
  // The catalog tables carry one `label` column and no Arabic label, so the snapshot's catalog labels
  // are English-only in v1: the comparison table on the Arabic page shows English catalog labels while
  // the rest of the page is Arabic. That is a known gap, tracked as the catalog label localization
  // question on #158; when the catalog gains a per-locale label this map gains its `ar` side and
  // nothing else changes.
  for (const row of [...moduleRows, ...featureRows, ...limitRows])
    catalogLabels.set(row.key, { en: row.label })

  const planRows = await db
    .select({
      code: plans.code,
      name: plans.name,
      versionId: planVersions.id,
      tagline: planMarketing.tagline,
      badge: planMarketing.badge,
      isHighlighted: planMarketing.isHighlighted,
      ctaLabel: planMarketing.ctaLabel,
      ctaTarget: planMarketing.ctaTarget,
      bullets: planMarketing.bullets,
    })
    .from(planVersions)
    .innerJoin(plans, eq(plans.id, planVersions.planId))
    .leftJoin(planMarketing, eq(planMarketing.planVersionId, planVersions.id))
    .where(and(eq(planVersions.status, "published"), eq(plans.isPublic, true)))
    .orderBy(asc(plans.sort), asc(plans.code))

  const versionIds = planRows.map((row) => row.versionId)
  const priceRows =
    versionIds.length === 0
      ? []
      : await db
          .select()
          .from(planPrices)
          .where(
            and(
              inArray(planPrices.planVersionId, versionIds),
              eq(planPrices.isActive, true)
            )
          )
          .orderBy(asc(planPrices.currency), asc(planPrices.interval))

  const pricesByVersion = new Map<string, SnapshotPlanPrice[]>()
  for (const price of priceRows) {
    const list = pricesByVersion.get(price.planVersionId) ?? []
    list.push({
      currency: price.currency,
      interval: price.interval,
      amountMinor: price.amountMinor,
    })
    pricesByVersion.set(price.planVersionId, list)
  }

  const entitlementRows =
    versionIds.length === 0
      ? []
      : await db
          .select({
            planVersionId: planEntitlements.planVersionId,
            key: planEntitlements.key,
          })
          .from(planEntitlements)
          .where(inArray(planEntitlements.planVersionId, versionIds))
  const keysByVersion = new Map<string, string[]>()
  for (const row of entitlementRows) {
    const list = keysByVersion.get(row.planVersionId) ?? []
    list.push(row.key)
    keysByVersion.set(row.planVersionId, list)
  }

  const candidate: SitePublishCandidate = {
    pages: pageRows
      .filter((page) => page.status !== "archived")
      .map((page) => ({
        key: page.key,
        slug: page.slug,
        blocks: (blocksByPage.get(page.id) ?? []).map((block) => ({
          id: block.id,
          type: block.type,
          data: block.data,
          isVisible: block.isVisible,
        })),
      })),
    media: mediaRows.map((row) => ({ id: row.id, alt: row.alt ?? null })),
    matrixCatalogKeys: matrixRows.map((row) => row.catalogKey),
    knownCatalogKeys: new Set(catalogLabels.keys()),
    // LR6 measures what the build actually fetches, so the settings document and the matrix rows are
    // counted with the pages rather than the pages alone.
    settings: settingsRows.map((row) => ({ key: row.key, data: row.data })),
    matrixRows: matrixRows.map((row) => ({
      catalogKey: row.catalogKey,
      group: row.group,
      position: row.position,
      isPublic: row.isPublic,
    })),
    // LR8 needs each plan's own keys, so a bullet cannot advertise something the plan excludes.
    plans: planRows.map((row) => ({
      code: row.code,
      entitlementKeys: keysByVersion.get(row.versionId) ?? [],
      bullets: row.bullets ?? [],
    })),
  }

  const snapshotInput: BuildSnapshotInput = {
    pages: pageRows.map((page) => ({
      key: page.key,
      status: page.status,
      slug: page.slug,
      seo: page.seo ?? null,
      blocks: (blocksByPage.get(page.id) ?? []).map((block) => ({
        type: block.type,
        position: block.position,
        isVisible: block.isVisible,
        data: block.data,
      })),
    })),
    settings: settingsRows.map((row) => ({ key: row.key, data: row.data })),
    media: mediaRows.map((row) => ({
      id: row.id,
      r2Key: row.r2Key,
      width: row.width,
      height: row.height,
      alt: row.alt ?? null,
    })),
    plans: planRows.map((row) => ({
      code: row.code,
      name: row.name,
      tagline: row.tagline ?? null,
      badge: row.badge ?? null,
      isHighlighted: row.isHighlighted ?? false,
      ctaLabel: row.ctaLabel ?? null,
      ctaTarget: row.ctaTarget ?? null,
      bullets: row.bullets ?? [],
      prices: pricesByVersion.get(row.versionId) ?? [],
    })),
    catalogLabels,
    matrix: matrixRows.map((row) => ({
      catalogKey: row.catalogKey,
      group: row.group,
      position: row.position,
      isPublic: row.isPublic,
    })),
  }

  return { candidate, snapshotInput }
}

/** Run the landing rules against the current draft without publishing it. */
export async function checkSite(db: DB): Promise<SitePublishCheck> {
  const { candidate, snapshotInput } = await assembleSiteCandidate(db)
  // The same snapshot the publish would write, so the panel can name the hash it would produce
  // rather than asking the operator to publish to find out (#1028).
  const { hash } = buildSiteSnapshot(snapshotInput)
  // The live hash is answered here rather than read from the panel's version list, which may not
  // have loaded when the operator clicks: a confirmation built from it said "nothing is live yet"
  // about a site that was published (#1028 capture, 2026-12-09).
  const current = await loadPublishedVersion(db)
  return {
    issues: validateSiteCandidate(candidate),
    contentHash: hash,
    pageCount: candidate.pages.length,
    liveContentHash: current?.contentHash ?? null,
  }
}

/**
 * Publish the current draft. Refuses with every rule issue rather than the first, so an editor can
 * fix them in one pass; a republish of identical content is a no-op that does not add a version.
 */
export async function publishSite(
  db: DB,
  admin: PlatformAdmin,
  input: SitePublishRequest,
  ctx: RequestContext
): Promise<SiteResult<SitePublishResult>> {
  const { candidate, snapshotInput } = await assembleSiteCandidate(db)
  const issues = validateSiteCandidate(candidate)
  if (issues.length > 0)
    return fail({
      error: Code.PUBLISH_VALIDATION_FAILED,
      msg: `The site cannot be published: ${issues.length} issue${
        issues.length === 1 ? "" : "s"
      }`,
      meta: { issues },
    })

  const { snapshot, hash } = buildSiteSnapshot(snapshotInput)
  const current = await loadPublishedVersion(db)

  if (current && current.contentHash === hash && !input.reason)
    return ok({
      data: {
        versionId: current.id,
        contentHash: current.contentHash,
        changed: false,
        publishedAt: (current.publishedAt ?? current.createdAt).toISOString(),
      },
    })

  let row: VersionRow
  try {
    row = await db.transaction(async (tx) => {
      if (current)
        await tx
          .update(siteContentVersions)
          .set({ status: "archived", updatedAt: new Date() })
          .where(eq(siteContentVersions.id, current.id))
      const [inserted] = await tx
        .insert(siteContentVersions)
        .values({
          status: "published",
          snapshot: snapshot as unknown as Record<string, unknown>,
          contentHash: hash,
          publishedAt: new Date(),
          publishedBy: admin.id,
          reason: input.reason ?? null,
        })
        .returning()
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.SITE_PUBLISHED,
        resource: "platform-site",
        resourceId: inserted!.id,
        before: current
          ? { versionId: current.id, contentHash: current.contentHash }
          : undefined,
        after: {
          versionId: inserted!.id,
          contentHash: hash,
          reason: input.reason ?? null,
        },
        ipAddress: ctx.ipAddress,
      })
      return inserted!
    })
  } catch (error) {
    if (isPublishConflict(error))
      return fail({
        error: Code.PUBLISH_CONFLICT,
        msg: "Another publish or rollback finished first; reload and try again",
      })
    throw error
  }

  return ok({
    data: {
      versionId: row.id,
      contentHash: row.contentHash,
      // A new version row is written even when the content is identical, but the live site did not
      // change, so the build trigger keys on this rather than on the row count.
      changed: current ? current.contentHash !== row.contentHash : true,
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    },
  })
}

/**
 * Restore an earlier snapshot by publishing it as a new row. The version being restored keeps its
 * own row, so the history shows both the rollback and what it replaced.
 */
export async function rollbackSite(
  db: DB,
  admin: PlatformAdmin,
  input: SiteRollbackRequest,
  ctx: RequestContext
): Promise<SiteResult<SitePublishResult>> {
  const [target] = await db
    .select()
    .from(siteContentVersions)
    .where(eq(siteContentVersions.id, input.versionId))
  if (!target)
    return fail({
      error: Code.VERSION_NOT_FOUND,
      msg: "No such content version",
    })
  if (target.status === "draft")
    return fail({
      error: Code.VERSION_NOT_ROLLBACKABLE,
      msg: "A draft has no published snapshot; publish it instead",
    })

  const current = await loadPublishedVersion(db)

  let row: VersionRow
  try {
    row = await db.transaction(async (tx) => {
      if (current)
        await tx
          .update(siteContentVersions)
          .set({ status: "archived", updatedAt: new Date() })
          .where(eq(siteContentVersions.id, current.id))
      const [inserted] = await tx
        .insert(siteContentVersions)
        .values({
          status: "published",
          snapshot: target.snapshot,
          contentHash: target.contentHash,
          publishedAt: new Date(),
          publishedBy: admin.id,
          reason: `rollback of ${target.id}: ${input.reason}`,
        })
        .returning()
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.SITE_ROLLED_BACK,
        resource: "platform-site",
        resourceId: inserted!.id,
        before: current
          ? { versionId: current.id, contentHash: current.contentHash }
          : undefined,
        after: {
          versionId: inserted!.id,
          contentHash: target.contentHash,
          restoredFrom: target.id,
          reason: input.reason,
        },
        ipAddress: ctx.ipAddress,
      })
      return inserted!
    })
  } catch (error) {
    if (isPublishConflict(error))
      return fail({
        error: Code.PUBLISH_CONFLICT,
        msg: "Another publish or rollback finished first; reload and try again",
      })
    throw error
  }

  return ok({
    data: {
      versionId: row.id,
      contentHash: row.contentHash,
      changed: current ? current.contentHash !== row.contentHash : true,
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    },
  })
}

export interface SiteRecomputeTrigger {
  /** Who triggered the recompute. Required: a published row must name who published it. */
  adminId: string
  reason: string
  ipAddress?: string | null
}

/**
 * Recompute the published snapshot from live data (LR7).
 *
 * The site resolves plan prices and catalog labels at publish time, so a plan publish would
 * otherwise leave the pricing section showing the old numbers until someone republished the site.
 * This re-runs the same assembly and hashing and writes a new version only when the hash changed,
 * so an unrelated plan edit costs nothing.
 */
export async function recomputePublishedSite(
  db: DB,
  trigger: SiteRecomputeTrigger
): Promise<SiteResult<{ changed: boolean; contentHash: string } | null>> {
  const current = await loadPublishedVersion(db)
  // Nothing published yet: there is no document to keep current.
  if (!current) return ok({ data: null })

  const { candidate, snapshotInput } = await assembleSiteCandidate(db)
  const issues = validateSiteCandidate(candidate)
  if (issues.length > 0)
    return fail({
      error: Code.PUBLISH_VALIDATION_FAILED,
      msg: `The site cannot be recomputed: ${issues.length} issue${
        issues.length === 1 ? "" : "s"
      }`,
      meta: { issues },
    })

  const { snapshot, hash } = buildSiteSnapshot(snapshotInput)
  if (hash === current.contentHash)
    return ok({ data: { changed: false, contentHash: hash } })

  let row: VersionRow
  try {
    row = await db.transaction(async (tx) => {
      await tx
        .update(siteContentVersions)
        .set({ status: "archived", updatedAt: new Date() })
        .where(eq(siteContentVersions.id, current.id))
      const [inserted] = await tx
        .insert(siteContentVersions)
        .values({
          status: "published",
          snapshot: snapshot as unknown as Record<string, unknown>,
          contentHash: hash,
          publishedAt: new Date(),
          publishedBy: trigger.adminId,
          reason: trigger.reason,
        })
        .returning()
      await writePlatformAudit(tx, {
        adminId: trigger.adminId,
        action: PLATFORM_AUDIT_ACTIONS.SITE_REPUBLISHED,
        resource: "platform-site",
        resourceId: inserted!.id,
        before: { versionId: current.id, contentHash: current.contentHash },
        after: {
          versionId: inserted!.id,
          contentHash: hash,
          reason: trigger.reason,
        },
        ipAddress: trigger.ipAddress ?? null,
      })
      return inserted!
    })
  } catch (error) {
    if (isPublishConflict(error))
      return fail({
        error: Code.PUBLISH_CONFLICT,
        msg: "Another publish or rollback finished first; reload and try again",
      })
    throw error
  }

  return ok({ data: { changed: true, contentHash: row.contentHash } })
}

/** Publish history, newest first: what was live, when, by whom and why. */
export async function listSiteVersions(db: DB): Promise<SiteVersionSummary[]> {
  const rows = await db
    .select()
    .from(siteContentVersions)
    .orderBy(desc(siteContentVersions.createdAt))
    .limit(VERSION_LIST_LIMIT)
  return rows.map(toVersionSummary)
}
