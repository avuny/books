import { z } from "@avuny/zod"
import {
  SITE_LOCALES,
  SiteContentVersionStatusSchema,
  type LocalizedText,
} from "./site.js"
import { isSiteBlockType, parseSiteBlockData } from "./site-blocks.js"

/**
 * Publish validation (landing spec 4.1), first cut for A8-03.
 *
 * These are the checks that can be made on a candidate snapshot without touching the database, kept
 * pure so the publish route, the editor's "check before publish" button and the tests all run the
 * same code.
 *
 * Two rules sit outside this list on purpose. LR4 (a matrix row points at a catalog key that exists
 * and is public) needs the catalog, so the service resolves the public keys and passes them in as
 * `knownCatalogKeys`; the check itself runs here so the editor's pre-flight sees it too. LR8 (plan
 * data is current) needs the plan tables and stays in the service, reported through the same issue
 * shape. LR5 (a hand-typed price cannot exist) needs no check at all: `PricingBlockSchema` has no
 * field for a price, a currency amount or a plan list, so a pricing block cannot carry one.
 */

export const SITE_PUBLISH_RULES = [
  "LR1",
  "LR2",
  "LR3",
  "LR4",
  "LR6",
  "LR8",
] as const

export type SitePublishRule = (typeof SITE_PUBLISH_RULES)[number]

export const SitePublishIssueSchema = z.object({
  rule: z.enum(SITE_PUBLISH_RULES),
  /** Where the problem is, e.g. `pages.home.blocks[2].headline.ar`. */
  path: z.string(),
  message: z.string(),
})

export type SitePublishIssue = z.infer<typeof SitePublishIssueSchema>

export interface SitePublishCandidateBlock {
  id: string
  type: string
  data: unknown
  isVisible: boolean
}

export interface SitePublishCandidatePage {
  key: string
  slug: LocalizedText
  blocks: SitePublishCandidateBlock[]
}

export interface SitePublishCandidateMedia {
  id: string
  alt: LocalizedText | null
}

export interface SitePublishCandidate {
  pages: SitePublishCandidatePage[]
  media: SitePublishCandidateMedia[]
  /** Catalog keys the matrix rows point at, as the service resolved them from the catalog tables. */
  matrixCatalogKeys: string[]
  /** Catalog keys that exist and are public; LR4 refuses a row pointing anywhere else. */
  knownCatalogKeys: Set<string>
  /** The settings document the snapshot carries, counted by LR6 because the build fetches it too. */
  settings?: unknown
  /** The matrix rows the snapshot carries, for the same reason. */
  matrixRows?: unknown
  /**
   * The public plans the snapshot carries, each with the entitlement keys of its published version
   * and the bullets its card claims. LR8 refuses a bullet that names a key the plan does not include,
   * so a Free plan cannot advertise a feature it does not have.
   */
  plans?: {
    code: string
    entitlementKeys: readonly string[]
    bullets: readonly string[]
  }[]
  locales?: readonly string[]
}

/** A snapshot larger than this is refused (LR6); the landing build fetches it on every build. */
export const SITE_SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024

const isLocalizedText = (value: unknown): value is LocalizedText => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false
  const keys = Object.keys(value)
  if (keys.length === 0) return false
  if (!keys.every((key) => SITE_LOCALES.includes(key as "en" | "ar")))
    return false
  return Object.values(value).every((v) => typeof v === "string")
}

/** Collect every localized string in a block's data with the path it sits at. */
const collectLocalized = (
  value: unknown,
  path: string,
  found: { path: string; text: LocalizedText }[]
): void => {
  if (isLocalizedText(value)) {
    found.push({ path, text: value })
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectLocalized(item, `${path}[${index}]`, found)
    )
    return
  }
  if (typeof value === "object" && value !== null)
    for (const [key, item] of Object.entries(value))
      collectLocalized(item, path ? `${path}.${key}` : key, found)
}

/** Every `mediaId` in a block's data, with its path. */
const collectMediaIds = (
  value: unknown,
  path: string,
  found: string[]
): void => {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectMediaIds(item, `${path}[${index}]`, found)
    )
    return
  }
  if (typeof value === "object" && value !== null)
    for (const [key, item] of Object.entries(value)) {
      if (key === "mediaId" && typeof item === "string") found.push(item)
      else collectMediaIds(item, path ? `${path}.${key}` : key, found)
    }
}

/** Internal link targets in a block's data, so LR3 can check the page exists. */
const collectInternalLinks = (
  value: unknown,
  path: string,
  found: { path: string; target: string }[]
): void => {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectInternalLinks(item, `${path}[${index}]`, found)
    )
    return
  }
  if (typeof value === "object" && value !== null)
    for (const [key, item] of Object.entries(value)) {
      const here = path ? `${path}.${key}` : key
      if (
        (key === "target" || key === "href") &&
        typeof item === "string" &&
        item.startsWith("/")
      )
        found.push({ path: here, target: item })
      else collectInternalLinks(item, here, found)
    }
}

/**
 * Check a candidate snapshot against the rules that do not need the database. Returns every issue
 * rather than the first, because an editor wants the whole list before publishing.
 */
export function validateSiteCandidate(
  candidate: SitePublishCandidate
): SitePublishIssue[] {
  const locales = candidate.locales ?? SITE_LOCALES
  const issues: SitePublishIssue[] = []
  const mediaById = new Map(candidate.media.map((item) => [item.id, item]))
  // LR3 resolves a link against every enabled locale's slug, not the English one only: a page whose
  // Arabic slug is `/ar/pricing` is still a page of the site, and the Arabic page may be the one a
  // reader is sent to.
  const internalTargets = new Set<string>()
  for (const page of candidate.pages)
    for (const locale of locales) {
      const slug = page.slug[locale as "en" | "ar"]
      if (slug && slug.trim().length > 0) internalTargets.add(slug)
    }

  // LR8: a marketing bullet must be a key the plan itself includes, not just a key that exists.
  for (const plan of candidate.plans ?? []) {
    const included = new Set(plan.entitlementKeys)
    plan.bullets.forEach((bullet, index) => {
      if (!included.has(bullet))
        issues.push({
          rule: "LR8",
          path: `plans.${plan.code}.bullets[${index}]`,
          message: `"${bullet}" is not a key this plan includes`,
        })
    })
  }

  for (const page of candidate.pages) {
    const pagePath = `pages.${page.key}`

    // LR1: a page's own slug and every localized string in its blocks, in every enabled locale.
    for (const locale of locales) {
      const slug = page.slug[locale as "en" | "ar"]
      if (!slug || slug.trim().length === 0)
        issues.push({
          rule: "LR1",
          path: `${pagePath}.slug.${locale}`,
          message: `the page has no slug in ${locale}`,
        })
    }

    page.blocks.forEach((block, index) => {
      const blockPath = `${pagePath}.blocks[${index}]`
      if (!isSiteBlockType(block.type)) {
        issues.push({
          rule: "LR6",
          path: `${blockPath}.type`,
          message: `unknown block type "${block.type}"`,
        })
        return
      }
      const parsed = parseSiteBlockData(block.type, block.data)
      if (!parsed.ok) {
        for (const issue of parsed.issues)
          issues.push({ rule: "LR6", path: blockPath, message: issue })
        return
      }

      const texts: { path: string; text: LocalizedText }[] = []
      collectLocalized(block.data, blockPath, texts)
      for (const { path, text } of texts)
        for (const locale of locales) {
          const value = text[locale as "en" | "ar"]
          if (!value || value.trim().length === 0)
            issues.push({
              rule: "LR1",
              path: `${path}.${locale}`,
              message: `no text in ${locale}`,
            })
        }

      // LR2: every referenced image exists and carries alt text in every enabled locale.
      const mediaIds: string[] = []
      collectMediaIds(block.data, blockPath, mediaIds)
      for (const mediaId of mediaIds) {
        const media = mediaById.get(mediaId)
        if (!media) {
          issues.push({
            rule: "LR2",
            path: `${blockPath}.mediaId`,
            message: `image ${mediaId} is not in the media library`,
          })
          continue
        }
        for (const locale of locales) {
          const alt = media.alt?.[locale as "en" | "ar"]
          if (!alt || alt.trim().length === 0)
            issues.push({
              rule: "LR2",
              path: `${blockPath}.mediaId`,
              message: `image ${mediaId} has no alt text in ${locale}`,
            })
        }
      }

      // LR3: an internal link has to land on a page that exists.
      const links: { path: string; target: string }[] = []
      collectInternalLinks(block.data, blockPath, links)
      for (const { path, target } of links) {
        if (target.startsWith("#")) continue
        const pathOnly = target.split("?")[0]!.split("#")[0]!
        if (
          !internalTargets.has(pathOnly) &&
          !internalTargets.has(pathOnly + "/")
        )
          issues.push({
            rule: "LR3",
            path,
            message: `"${target}" is not a page of the site in ${locales.join(", ")}`,
          })
      }
    })
  }

  // LR4: matrix rows may only point at catalog keys that exist and are public.
  candidate.matrixCatalogKeys.forEach((key, index) => {
    if (!candidate.knownCatalogKeys.has(key))
      issues.push({
        rule: "LR4",
        path: `matrix[${index}]`,
        message: `"${key}" is not a public catalog key`,
      })
  })

  // LR6: the snapshot has to stay small enough for the build to fetch. What ships is the pages plus
  // the settings document plus the matrix rows, so all three are measured, not the pages alone.
  // TextEncoder rather than Buffer: this package is imported by the web apps too.
  const bytes = new TextEncoder().encode(
    JSON.stringify({
      pages: candidate.pages,
      settings: candidate.settings ?? null,
      matrix: candidate.matrixRows ?? [],
    })
  ).length
  if (bytes > SITE_SNAPSHOT_MAX_BYTES)
    issues.push({
      rule: "LR6",
      path: "pages",
      message: `the snapshot is ${bytes} bytes, over the ${SITE_SNAPSHOT_MAX_BYTES} byte limit`,
    })

  return issues
}

/** Publish, rollback and the version list (A8-03 step 2). */
export const SitePublishRequestSchema = z.object({
  /** Why the site is being published. Optional on a first publish, useful in the history. */
  reason: z.string().trim().max(500).optional(),
})

export type SitePublishRequest = z.infer<typeof SitePublishRequestSchema>

export const SiteRollbackRequestSchema = z.object({
  versionId: z.string().uuid(),
  /** Rollback is a public act, so it always carries a reason. */
  reason: z.string().trim().min(1).max(500),
})

export type SiteRollbackRequest = z.infer<typeof SiteRollbackRequestSchema>

/** The editor's pre-flight: every rule issue on the current draft, without publishing it. */
export const SitePublishCheckSchema = z.object({
  issues: z.array(SitePublishIssueSchema),
  /**
   * The hash publishing this draft would produce (#1028). The panel names what will change by
   * showing the live hash moving to this one, and it cannot compute the hash itself: the snapshot
   * is assembled on the server from the rows the editor wrote.
   */
  contentHash: z.string().length(64),
  /** How many pages would go live with this publish. */
  pageCount: z.number().int().nonnegative(),
  /**
   * The hash of the version that is live right now, or null when nothing is. It is answered here
   * rather than read from the panel's version list: a confirmation built from a list that has not
   * loaded yet says "nothing is live yet" about a published site (#1028).
   */
  liveContentHash: z.string().length(64).nullable(),
})

export type SitePublishCheck = z.infer<typeof SitePublishCheckSchema>

export const SitePublishResultSchema = z.object({
  versionId: z.string().uuid(),
  contentHash: z.string().length(64),
  /** False when the live content did not change, so the landing build has nothing to rebuild. */
  changed: z.boolean(),
  publishedAt: z.string().datetime(),
})

export type SitePublishResult = z.infer<typeof SitePublishResultSchema>

export const SiteVersionSummarySchema = z.object({
  id: z.string().uuid(),
  status: SiteContentVersionStatusSchema,
  contentHash: z.string().length(64),
  publishedAt: z.string().datetime().nullable(),
  publishedBy: z.string().uuid().nullable(),
  reason: z.string().nullable(),
  createdAt: z.string().datetime(),
})

export type SiteVersionSummary = z.infer<typeof SiteVersionSummarySchema>
