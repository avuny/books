import { z } from "@avuny/zod"
import { LocalizedTextSchema, SiteMediaMimeSchema } from "./site.js"

/**
 * Landing media, first slice (A8-01b-1): the upload, the stored original and its alt text.
 *
 * No resized variants appear here on purpose. LANDING-SPEC 3.2 says sizes are generated at upload,
 * but where they come from is still open (Cloudflare transformations through the Images binding, or
 * resizing inside the Worker). The upload path does not depend on that answer, so it ships first
 * and the variant step is added on top of it. Nothing here names or generates a variant.
 */

/** Largest original stored. LANDING-SPEC 3.2 asks for a maximum without naming one. */
export const SITE_MEDIA_MAX_BYTES = 5 * 1024 * 1024

/** Longest alt text per locale: past this it is a paragraph, and nobody hears it read out. */
export const SITE_MEDIA_ALT_MAX_LENGTH = 300

/**
 * Alt text as it is stored at upload: per locale, optional, and length-capped.
 *
 * It is deliberately not required here. LANDING-SPEC 3.2 says alt text is required in both
 * languages before publish, and LR2 is where that is enforced, because an image uploaded mid-edit
 * has no alt text yet and refusing the upload only pushes the editor into typing something untrue.
 * The media library shows which images still lack a locale; publish refuses them.
 */
export const SiteMediaAltSchema = LocalizedTextSchema.superRefine((alt, ctx) => {
  for (const [locale, value] of Object.entries(alt)) {
    if (typeof value !== "string") continue
    if (value.trim().length > SITE_MEDIA_ALT_MAX_LENGTH)
      ctx.addIssue({
        code: "custom",
        path: [locale],
        message: `alt text is at most ${SITE_MEDIA_ALT_MAX_LENGTH} characters per locale`,
      })
  }
})

/**
 * A stored image as the admin app sees it. `url` is the authenticated read route, not a public
 * address: the public media hostname is part of the Q17 decision and nothing here presumes it.
 */
export const SiteMediaDtoSchema = z.object({
  id: z.string().uuid(),
  mime: SiteMediaMimeSchema,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  alt: LocalizedTextSchema,
  /** Authenticated read route for the admin app. Public delivery is a later step. */
  url: z.string(),
  /** Locales with no alt text yet. Empty for an image that is ready for LR2. */
  missingAltLocales: z.array(z.string()),
  createdAt: z.string(),
})

export type SiteMediaDto = z.infer<typeof SiteMediaDtoSchema>

/**
 * The non-file fields of the multipart upload. `alt` arrives as a JSON string because a multipart
 * form cannot carry an object; the route parses it and validates it against `SiteMediaAltSchema`.
 */
export const SiteMediaUploadFieldsSchema = z.object({
  alt: z.string().optional(),
})

export type SiteMediaUploadFields = z.infer<typeof SiteMediaUploadFieldsSchema>
