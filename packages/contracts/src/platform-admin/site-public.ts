import { z } from "@avuny/zod"
import { SiteLocaleSchema } from "./site.js"

/**
 * The public read API's document (A8-03 step 3).
 *
 * Publishing resolves the whole site once. This is that snapshot projected for one locale, which is
 * what the landing build consumes: every localized string is a plain string, media carries a public
 * URL when the media hostname is configured, and the content hash is the ETag the build keys on.
 *
 * These routes are unauthenticated by design and serve only the published row. Draft content never
 * appears here, and there is no route in this file that writes anything.
 */

export const SitePublicBlockSchema = z.object({
  type: z.string(),
  position: z.number().int(),
  /** Localized strings inside the block data are already resolved to this document's locale. */
  data: z.record(z.string(), z.unknown()),
})

export type SitePublicBlock = z.infer<typeof SitePublicBlockSchema>

export const SitePublicPageSchema = z.object({
  key: z.string(),
  slug: z.string(),
  seo: z.record(z.string(), z.unknown()).nullable(),
  blocks: z.array(SitePublicBlockSchema),
})

export type SitePublicPage = z.infer<typeof SitePublicPageSchema>

export const SitePublicMediaSchema = z.object({
  /** Storage path, always present. */
  path: z.string(),
  /** Absolute public URL, or null while the public media hostname is undecided (Q17). */
  url: z.string().nullable(),
  width: z.number().int(),
  height: z.number().int(),
  alt: z.string(),
})

export type SitePublicMedia = z.infer<typeof SitePublicMediaSchema>

export const SitePublicPlanSchema = z.object({
  code: z.string(),
  name: z.string(),
  tagline: z.string().nullable(),
  badge: z.string().nullable(),
  isHighlighted: z.boolean(),
  ctaLabel: z.string().nullable(),
  ctaTarget: z.string().nullable(),
  bullets: z.array(z.object({ key: z.string(), label: z.string() })),
  prices: z.array(
    z.object({
      currency: z.string(),
      interval: z.string(),
      amountMinor: z.number().int(),
    })
  ),
})

export type SitePublicPlan = z.infer<typeof SitePublicPlanSchema>

export const SitePublicMatrixRowSchema = z.object({
  catalogKey: z.string(),
  group: z.string(),
  position: z.number().int(),
  label: z.string(),
})

export type SitePublicMatrixRow = z.infer<typeof SitePublicMatrixRowSchema>

export const SitePublicSiteSchema = z.object({
  version: z.number().int(),
  locale: SiteLocaleSchema,
  contentHash: z.string().length(64),
  publishedAt: z.string().datetime(),
  pages: z.array(SitePublicPageSchema),
  settings: z.record(z.string(), z.unknown()),
  media: z.record(z.string(), SitePublicMediaSchema),
  plans: z.array(SitePublicPlanSchema),
  matrix: z.array(SitePublicMatrixRowSchema),
})

export type SitePublicSite = z.infer<typeof SitePublicSiteSchema>

export const SitePublicPlansSchema = z.object({
  locale: SiteLocaleSchema,
  contentHash: z.string().length(64),
  plans: z.array(SitePublicPlanSchema),
})

export type SitePublicPlans = z.infer<typeof SitePublicPlansSchema>

/** What the landing build asks for to decide whether it has anything to rebuild. */
export const SitePublicVersionSchema = z.object({
  contentHash: z.string().length(64),
  publishedAt: z.string().datetime(),
  snapshotVersion: z.number().int(),
})

export type SitePublicVersion = z.infer<typeof SitePublicVersionSchema>
