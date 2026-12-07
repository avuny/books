import { z } from "@avuny/zod"
import { LocalizedTextSchema, SiteSeoSchema } from "./site.js"
import { SiteHrefSchema } from "./site-blocks.js"

/**
 * The landing's global settings document (A8-02b). Typed and versioned rather than an open record:
 * the settings screen edits these fields, the build reads them, and a key nobody defined has nowhere
 * to live.
 *
 * `version` is part of the document, not a column: a stored document says which shape it was written
 * in, so a later shape can migrate it instead of guessing. There is one document, under the key
 * `site`; the key is in the URL so a second document (a future `legal`, say) does not need a schema
 * change here.
 */
export const SITE_SETTINGS_KEY = "site"

export const SITE_SETTINGS_VERSION = 1

export const SiteNavigationItemSchema = z
  .object({
    label: LocalizedTextSchema,
    href: SiteHrefSchema,
  })
  .strict()

export type SiteNavigationItem = z.infer<typeof SiteNavigationItemSchema>

export const SiteSocialLinkSchema = z
  .object({
    /** A short name the landing maps to an icon, e.g. `x`, `linkedin`, `facebook`. */
    platform: z.string().min(1).max(32),
    url: z.string().url().max(2048),
  })
  .strict()

export type SiteSocialLink = z.infer<typeof SiteSocialLinkSchema>

export const SiteFooterColumnSchema = z
  .object({
    heading: LocalizedTextSchema,
    links: z.array(SiteNavigationItemSchema).max(12),
  })
  .strict()

export type SiteFooterColumn = z.infer<typeof SiteFooterColumnSchema>

export const SiteSettingsDocumentSchema = z
  .object({
    version: z.literal(SITE_SETTINGS_VERSION),
    brand: z
      .object({
        name: LocalizedTextSchema,
        tagline: LocalizedTextSchema,
      })
      .strict(),
    contact: z
      .object({
        email: z.string().email().max(320).nullable(),
        phone: z.string().min(3).max(40).nullable(),
        address: LocalizedTextSchema,
      })
      .strict(),
    social: z.array(SiteSocialLinkSchema).max(12),
    navigation: z.array(SiteNavigationItemSchema).max(12),
    footer: z
      .object({
        note: LocalizedTextSchema,
        columns: z.array(SiteFooterColumnSchema).max(6),
      })
      .strict(),
    defaultSeo: SiteSeoSchema,
  })
  .strict()

export type SiteSettingsDocument = z.infer<typeof SiteSettingsDocumentSchema>

/** A blank but valid document, so a fresh install has something the screen can open and edit. */
export const SITE_SETTINGS_DEFAULTS: SiteSettingsDocument = {
  version: SITE_SETTINGS_VERSION,
  brand: { name: {}, tagline: {} },
  contact: { email: null, phone: null, address: {} },
  social: [],
  navigation: [],
  footer: { note: {}, columns: [] },
  defaultSeo: { title: {}, description: {}, ogImageUrl: null },
}
