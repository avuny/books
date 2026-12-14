import { z } from "@avuny/zod"

/**
 * Landing site content (A8, landing spec 3.2). Only the shared value shapes live here in A8-01a; the
 * per-block schemas and the publish/validation contracts arrive with A8-01c.
 */

/** Locales the site is written in. Same pair as the notification templates. */
export const SITE_LOCALES = ["en", "ar"] as const

export const SiteLocaleSchema = z.enum(SITE_LOCALES)

export type SiteLocale = z.infer<typeof SiteLocaleSchema>

/**
 * One localized string, stored as a single jsonb column `{ en, ar }`. Both sides are optional at the
 * type level: a draft may be half translated, and "every enabled locale has text" is publish
 * validation (LR1), not a shape rule. A missing locale and an empty string mean the same thing.
 */
export const LocalizedTextSchema = z.object({
  en: z.string().optional(),
  ar: z.string().optional(),
})

export type LocalizedText = z.infer<typeof LocalizedTextSchema>

/** Per-page search and social metadata, one entry per locale. */
export const SiteSeoSchema = z.object({
  title: LocalizedTextSchema,
  description: LocalizedTextSchema,
  /** Absolute URL of an uploaded image, or null when the page uses the site default. */
  ogImageUrl: z.string().url().nullable(),
})

export type SiteSeo = z.infer<typeof SiteSeoSchema>

export const SITE_PAGE_STATUSES = ["draft", "published", "archived"] as const

export const SitePageStatusSchema = z.enum(SITE_PAGE_STATUSES)

export type SitePageStatus = z.infer<typeof SitePageStatusSchema>

export const SITE_CONTENT_VERSION_STATUSES = ["draft", "published", "archived"] as const

export const SiteContentVersionStatusSchema = z.enum(SITE_CONTENT_VERSION_STATUSES)

export type SiteContentVersionStatus = z.infer<
  typeof SiteContentVersionStatusSchema
>

/** Allowed media types at upload (landing spec 3.3). SVG is accepted only after sanitizing. */
export const SITE_MEDIA_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/svg+xml",
] as const

export const SiteMediaMimeSchema = z.enum(SITE_MEDIA_MIME_TYPES)

export type SiteMediaMime = z.infer<typeof SiteMediaMimeSchema>
