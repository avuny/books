import { createHash } from "node:crypto"
import type { LocalizedText } from "@avuny/contracts/platform-admin"

/**
 * Snapshot assembly (A8-03 step 1). One function turns the rows the editor wrote into the single
 * document the landing renders, and a hash of it.
 *
 * Two properties matter more than the shape:
 *
 * - The hash is stable for unchanged content, because the landing build skips when it has not
 *   changed. So the document carries no timestamps, no row ids that a republish would change, keys
 *   are sorted before hashing, and the two lists that are sets rather than sequences (plans by
 *   `code`, each plan's `prices` by currency then interval) are ordered here rather than left to the
 *   caller.
 * - Media is referenced by its storage path, not by an absolute URL. The public media hostname is a
 *   deploy setting the owner has not chosen yet, and keeping it out of the snapshot means changing it
 *   does not invalidate every published version.
 */

export const SITE_SNAPSHOT_VERSION = 1

export interface SnapshotMedia {
  path: string
  width: number
  height: number
  alt: LocalizedText
}

export interface SnapshotBlock {
  type: string
  position: number
  isVisible: boolean
  data: Record<string, unknown>
}

export interface SnapshotPage {
  key: string
  slug: LocalizedText
  seo: unknown
  blocks: SnapshotBlock[]
}

export interface SnapshotPlanPrice {
  currency: string
  interval: string
  amountMinor: number
}

export interface SnapshotPlanCard {
  code: string
  name: string
  tagline: LocalizedText | null
  badge: LocalizedText | null
  isHighlighted: boolean
  ctaLabel: LocalizedText | null
  ctaTarget: string | null
  bullets: { key: string; label: LocalizedText }[]
  prices: SnapshotPlanPrice[]
}

export interface SnapshotMatrixRow {
  catalogKey: string
  group: string
  position: number
  label: LocalizedText
}

export interface SiteSnapshot {
  version: number
  pages: SnapshotPage[]
  settings: Record<string, unknown>
  media: Record<string, SnapshotMedia>
  plans: SnapshotPlanCard[]
  matrix: SnapshotMatrixRow[]
}

/** Sort object keys recursively so two documents with the same content hash the same. */
const canonicalize = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value === null || typeof value !== "object") return value
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return Object.fromEntries(
    entries.map(([key, item]) => [key, canonicalize(item)])
  )
}

export const canonicalSnapshotJson = (snapshot: SiteSnapshot): string =>
  JSON.stringify(canonicalize(snapshot))

export const hashSnapshot = (snapshot: SiteSnapshot): string =>
  createHash("sha256").update(canonicalSnapshotJson(snapshot)).digest("hex")

export interface BuildSnapshotInput {
  pages: {
    key: string
    status: string
    slug: LocalizedText
    seo: unknown
    blocks: {
      type: string
      position: number
      isVisible: boolean
      data: Record<string, unknown>
    }[]
  }[]
  settings: { key: string; data: Record<string, unknown> }[]
  media: {
    id: string
    r2Key: string
    width: number
    height: number
    alt: LocalizedText | null
  }[]
  plans: {
    code: string
    name: string
    tagline: LocalizedText | null
    badge: LocalizedText | null
    isHighlighted: boolean
    ctaLabel: LocalizedText | null
    ctaTarget: string | null
    bullets: string[]
    prices: SnapshotPlanPrice[]
  }[]
  catalogLabels: Map<string, LocalizedText>
  matrix: { catalogKey: string; group: string; position: number; isPublic: boolean }[]
}

/**
 * Prices are a set, not a sequence: the same plan can carry EGP monthly and USD monthly, and the row
 * order out of the database is not promised. Ordered by currency then interval so the hash is stable.
 */
const comparePrice = (a: SnapshotPlanPrice, b: SnapshotPlanPrice): number =>
  a.currency === b.currency
    ? a.interval < b.interval
      ? -1
      : a.interval > b.interval
        ? 1
        : 0
    : a.currency < b.currency
      ? -1
      : 1

/**
 * Assemble the snapshot. Pages that are archived are left out; everything else is included as it
 * stands, with blocks in their stored order and matrix rows in theirs. A matrix row whose catalog key
 * has no label is kept with an empty label rather than dropped, because LR4 already refused the
 * publish if the key was unknown, and a silent drop would hide the mismatch.
 */
export function buildSiteSnapshot(input: BuildSnapshotInput): {
  snapshot: SiteSnapshot
  hash: string
} {
  const media = new Map<string, SnapshotMedia>()
  for (const item of input.media)
    media.set(item.id, {
      path: item.r2Key,
      width: item.width,
      height: item.height,
      alt: item.alt ?? {},
    })

  const snapshot: SiteSnapshot = {
    version: SITE_SNAPSHOT_VERSION,
    pages: input.pages
      .filter((page) => page.status !== "archived")
      .map((page) => ({
        key: page.key,
        slug: page.slug,
        seo: page.seo ?? null,
        blocks: [...page.blocks]
          .sort((a, b) => a.position - b.position)
          .map((block) => ({
            type: block.type,
            position: block.position,
            isVisible: block.isVisible,
            data: block.data,
          })),
      }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
    settings: Object.fromEntries(
      input.settings
        .slice()
        .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
        .map((row) => [row.key, row.data])
    ),
    media: Object.fromEntries(
      [...media.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    ),
    plans: [...input.plans]
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
      .map((plan) => ({
        code: plan.code,
        name: plan.name,
        tagline: plan.tagline,
        badge: plan.badge,
        isHighlighted: plan.isHighlighted,
        ctaLabel: plan.ctaLabel,
        ctaTarget: plan.ctaTarget,
        bullets: plan.bullets.map((key) => ({
          key,
          label: input.catalogLabels.get(key) ?? {},
        })),
        prices: [...plan.prices].sort(comparePrice),
      })),
    matrix: input.matrix
      .filter((row) => row.isPublic)
      .sort(
        (a, b) =>
          a.position - b.position ||
          (a.catalogKey < b.catalogKey ? -1 : a.catalogKey > b.catalogKey ? 1 : 0)
      )
      .map((row) => ({
        catalogKey: row.catalogKey,
        group: row.group,
        position: row.position,
        label: input.catalogLabels.get(row.catalogKey) ?? {},
      })),
  }

  return { snapshot, hash: hashSnapshot(snapshot) }
}
