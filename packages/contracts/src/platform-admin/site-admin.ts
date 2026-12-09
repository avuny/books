import { z } from "@avuny/zod"
import { SiteSettingsDocumentSchema } from "./site-settings.js"
import { LocalizedTextSchema, SitePageStatusSchema, SiteSeoSchema } from "./site.js"

/**
 * Admin DTOs and input schemas for landing content (A8-01c-2). These are the shapes the editor sends
 * and reads: pages, their blocks, the global settings document and the matrix rows. Publishing
 * (validation LR1 to LR8, snapshots, rollback) is A8-03 and is not here.
 */

export const SiteErrorCode = {
  PAGE_NOT_FOUND: "PAGE_NOT_FOUND",
  PAGE_KEY_TAKEN: "PAGE_KEY_TAKEN",
  BLOCK_NOT_FOUND: "BLOCK_NOT_FOUND",
  /** The type is not in `SITE_BLOCK_SCHEMAS`. */
  BLOCK_TYPE_UNKNOWN: "BLOCK_TYPE_UNKNOWN",
  /** The block's data does not match its type; the message lists the field paths. */
  BLOCK_DATA_INVALID: "BLOCK_DATA_INVALID",
  SETTINGS_NOT_FOUND: "SETTINGS_NOT_FOUND",
  /** Two rows in one matrix request carry the same catalog key. */
  MATRIX_KEY_DUPLICATE: "MATRIX_KEY_DUPLICATE",
  /** The candidate failed a landing rule; `meta.issues` carries every issue found. */
  PUBLISH_VALIDATION_FAILED: "PUBLISH_VALIDATION_FAILED",
  /** The version asked for does not exist. */
  VERSION_NOT_FOUND: "VERSION_NOT_FOUND",
  /** The version exists but is a draft, so there is no published snapshot to restore. */
  VERSION_NOT_ROLLBACKABLE: "VERSION_NOT_ROLLBACKABLE",
  /** A rollback was asked for on a site that has never been published. */
  NO_PUBLISHED_VERSION: "NO_PUBLISHED_VERSION",
  /** Another publish or rollback committed first; the caller should reload and retry. */
  PUBLISH_CONFLICT: "PUBLISH_CONFLICT",
  /** A public read was made before the site was ever published. */
  NOT_PUBLISHED: "NOT_PUBLISHED",
  /** No media row with that id, or its object is gone from the bucket. */
  MEDIA_NOT_FOUND: "MEDIA_NOT_FOUND",
  /** The bytes are not one of the five types the media table accepts. */
  MEDIA_TYPE_UNSUPPORTED: "MEDIA_TYPE_UNSUPPORTED",
  /** The original is larger than SITE_MEDIA_MAX_BYTES. */
  MEDIA_TOO_LARGE: "MEDIA_TOO_LARGE",
  /** The type is accepted but its dimensions could not be read, so width and height are unknown. */
  MEDIA_IMAGE_UNREADABLE: "MEDIA_IMAGE_UNREADABLE",
  /** The bytes are fine but no bucket is bound to this Worker yet. */
  MEDIA_STORE_UNAVAILABLE: "MEDIA_STORE_UNAVAILABLE",
  /** Alt text was sent but is not a valid localized string, or is longer than the limit. */
  MEDIA_ALT_INVALID: "MEDIA_ALT_INVALID",
} as const

export type SiteErrorCode = (typeof SiteErrorCode)[keyof typeof SiteErrorCode]

export const SITE_PAGE_KEY_PATTERN = /^[a-z][a-z0-9-]*$/

export const SiteBlockDtoSchema = z.object({
  id: z.string().uuid(),
  pageId: z.string().uuid(),
  position: z.number().int(),
  type: z.string(),
  data: z.record(z.string(), z.unknown()),
  isVisible: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export type SiteBlockDto = z.infer<typeof SiteBlockDtoSchema>

export const SitePageSummarySchema = z.object({
  id: z.string().uuid(),
  key: z.string(),
  status: SitePageStatusSchema,
  slug: LocalizedTextSchema,
  seo: SiteSeoSchema.nullable(),
  blockCount: z.number().int(),
  updatedAt: z.string().datetime(),
})

export type SitePageSummary = z.infer<typeof SitePageSummarySchema>

export const SitePageDetailSchema = SitePageSummarySchema.extend({
  blocks: z.array(SiteBlockDtoSchema),
})

export type SitePageDetail = z.infer<typeof SitePageDetailSchema>

export const CreateSitePageSchema = z
  .object({
    key: z.string().regex(SITE_PAGE_KEY_PATTERN, {
      message: "lowercase letters, digits and dashes, starting with a letter",
    }),
    slug: LocalizedTextSchema,
    seo: SiteSeoSchema.nullable().optional(),
  })
  .strict()

export type CreateSitePage = z.infer<typeof CreateSitePageSchema>

/** `key` is not here on purpose: links and the build reference it, so renaming is a new page. */
export const UpdateSitePageSchema = z
  .object({
    slug: LocalizedTextSchema.optional(),
    seo: SiteSeoSchema.nullable().optional(),
    status: SitePageStatusSchema.optional(),
  })
  .strict()

export type UpdateSitePage = z.infer<typeof UpdateSitePageSchema>

export const CreateSiteBlockSchema = z
  .object({
    type: z.string().min(1),
    /** Validated against the type's schema on write; omitted means the type's minimal document. */
    data: z.record(z.string(), z.unknown()).optional(),
    /** Appends to the end of the page when omitted. */
    position: z.number().int().min(0).optional(),
  })
  .strict()

export type CreateSiteBlock = z.infer<typeof CreateSiteBlockSchema>

export const UpdateSiteBlockSchema = z
  .object({
    data: z.record(z.string(), z.unknown()).optional(),
    isVisible: z.boolean().optional(),
  })
  .strict()

export type UpdateSiteBlock = z.infer<typeof UpdateSiteBlockSchema>

/** The complete block order for one page, as block ids. Every id must belong to that page. */
export const ReorderSiteBlocksSchema = z
  .object({
    blockIds: z.array(z.string().uuid()).min(1),
  })
  .strict()

export type ReorderSiteBlocks = z.infer<typeof ReorderSiteBlocksSchema>

export const SiteSettingsDtoSchema = z.object({
  key: z.string(),
  data: SiteSettingsDocumentSchema,
  updatedAt: z.string().datetime(),
})

export type SiteSettingsDto = z.infer<typeof SiteSettingsDtoSchema>

export const PutSiteSettingsSchema = z
  .object({
    /** The typed document from ./site-settings.ts, not an open record: a key nobody defined cannot
     * be stored, and the screen edits exactly what this schema allows. */
    data: SiteSettingsDocumentSchema,
  })
  .strict()

export type PutSiteSettings = z.infer<typeof PutSiteSettingsSchema>

export const SiteMatrixRowDtoSchema = z.object({
  id: z.string().uuid(),
  catalogKey: z.string(),
  group: z.string(),
  position: z.number().int(),
  isPublic: z.boolean(),
})

export type SiteMatrixRowDto = z.infer<typeof SiteMatrixRowDtoSchema>

/**
 * The whole matrix, in display order: the row's `position` is its index here, so a drag reorder is
 * one request and cannot leave gaps. `catalogKey` uniqueness is enforced per request and by the
 * table's unique index.
 */
export const PutSiteMatrixSchema = z
  .object({
    rows: z
      .array(
        z
          .object({
            catalogKey: z
              .string()
              .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/, {
                message: "a lowercase dotted catalog key such as inventory.stock_movements",
              }),
            group: z.string().regex(/^[a-z][a-z0-9_]*$/, {
              message: "a lowercase group key such as inventory",
            }),
            isPublic: z.boolean(),
          })
          .strict()
      )
      .max(200),
  })
  .strict()

export type PutSiteMatrix = z.infer<typeof PutSiteMatrixSchema>
