import { eq, siteContentVersions, type DB } from "@avuny/db"
import {
  SITE_LOCALES,
  type SiteLocale,
  type SitePublicPlan,
  type SitePublicPlans,
  type SitePublicSite,
  type SitePublicVersion,
} from "@avuny/contracts/platform-admin"
import type { SiteSnapshot } from "./site-snapshot.js"

/**
 * The public read side of the landing (A8-03 step 3).
 *
 * Publishing resolves the site once into an immutable snapshot; these functions project that
 * snapshot for one locale and answer the three public routes. Nothing here writes, and nothing here
 * can reach a draft: only the row with status `published` is ever read.
 */

export interface PublishedSite {
  snapshot: SiteSnapshot
  contentHash: string
  publishedAt: Date
}

/** The published snapshot, or null when the site has never been published. */
export async function loadPublishedSite(db: DB): Promise<PublishedSite | null> {
  const [row] = await db
    .select()
    .from(siteContentVersions)
    .where(eq(siteContentVersions.status, "published"))
  if (!row) return null
  return {
    snapshot: row.snapshot as unknown as SiteSnapshot,
    contentHash: row.contentHash,
    publishedAt: row.publishedAt ?? row.createdAt,
  }
}

const isLocalizedText = (value: Record<string, unknown>): boolean => {
  const keys = Object.keys(value)
  return (
    keys.length > 0 &&
    keys.every((key) => (SITE_LOCALES as readonly string[]).includes(key)) &&
    Object.values(value).every((item) => typeof item === "string")
  )
}

/**
 * Replace every localized value with its text in `locale`, recursing through block data, settings
 * and SEO fields. Anything that is not a localized pair is left alone, so a value that happens to be
 * an object with other keys survives intact.
 */
export function resolveLocalized(value: unknown, locale: SiteLocale): unknown {
  if (Array.isArray(value)) return value.map((item) => resolveLocalized(item, locale))
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>
    if (isLocalizedText(record)) {
      const text = record as Record<string, string>
      return text[locale] ?? text.en ?? Object.values(text)[0] ?? ""
    }
    return Object.fromEntries(
      Object.entries(record).map(([key, item]) => [
        key,
        resolveLocalized(item, locale),
      ])
    )
  }
  return value
}

const asText = (value: unknown): string =>
  typeof value === "string" ? value : ""

const asTextOrNull = (value: unknown): string | null =>
  typeof value === "string" ? value : null

/** Project the published snapshot for one locale: what the landing build renders. */
export function projectSiteSnapshot(
  published: PublishedSite,
  locale: SiteLocale,
  mediaBaseUrl = ""
): SitePublicSite {
  const base = mediaBaseUrl.replace(/\/+$/, "")
  const { snapshot } = published

  return {
    version: snapshot.version,
    locale,
    contentHash: published.contentHash,
    publishedAt: published.publishedAt.toISOString(),
    pages: snapshot.pages.map((page) => ({
      key: page.key,
      slug: asText(resolveLocalized(page.slug, locale)),
      seo:
        (resolveLocalized(page.seo, locale) as Record<string, unknown> | null) ??
        null,
      blocks: page.blocks.map((block) => ({
        type: block.type,
        position: block.position,
        data: resolveLocalized(block.data, locale) as Record<string, unknown>,
      })),
    })),
    settings: resolveLocalized(snapshot.settings, locale) as Record<
      string,
      unknown
    >,
    media: Object.fromEntries(
      Object.entries(snapshot.media).map(([id, item]) => [
        id,
        {
          path: item.path,
          url: base ? `${base}/${item.path}` : null,
          width: item.width,
          height: item.height,
          alt: asText(resolveLocalized(item.alt, locale)),
        },
      ])
    ),
    plans: snapshot.plans.map(
      (plan): SitePublicPlan => ({
        code: plan.code,
        name: plan.name,
        tagline: asTextOrNull(resolveLocalized(plan.tagline, locale)),
        badge: asTextOrNull(resolveLocalized(plan.badge, locale)),
        isHighlighted: plan.isHighlighted,
        ctaLabel: asTextOrNull(resolveLocalized(plan.ctaLabel, locale)),
        ctaTarget: plan.ctaTarget,
        bullets: plan.bullets.map((bullet) => ({
          key: bullet.key,
          label: asText(resolveLocalized(bullet.label, locale)),
        })),
        prices: plan.prices.map((price) => ({
          currency: price.currency,
          interval: price.interval,
          amountMinor: price.amountMinor,
        })),
      })
    ),
    matrix: snapshot.matrix.map((row) => ({
      catalogKey: row.catalogKey,
      group: row.group,
      position: row.position,
      label: asText(resolveLocalized(row.label, locale)),
    })),
  }
}

/** The pricing section on its own, for a client that renders only the plans. */
export function projectPlans(
  published: PublishedSite,
  locale: SiteLocale,
  mediaBaseUrl = ""
): SitePublicPlans {
  const site = projectSiteSnapshot(published, locale, mediaBaseUrl)
  return {
    locale,
    contentHash: published.contentHash,
    plans: site.plans,
  }
}

/** What the build asks for before it fetches the document. */
export function projectVersion(published: PublishedSite): SitePublicVersion {
  return {
    contentHash: published.contentHash,
    publishedAt: published.publishedAt.toISOString(),
    snapshotVersion: published.snapshot.version,
  }
}
