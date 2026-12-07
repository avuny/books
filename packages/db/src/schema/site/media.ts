import { sql } from "drizzle-orm"
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import type { LocalizedText, SiteMediaMime } from "@avuny/contracts/platform-admin"
import { pk, timestamps } from "../_helpers.js"
import { platformAdmins } from "../platform/admins.js"

/**
 * SITE_MEDIA: the media library (landing spec 3.2). Only the admin uploads here; the row holds the
 * R2 object key, the facts the renderer needs to size the image, and alt text per locale.
 *
 * `r2_key` is unique because one object backs one row. Width, height and byte size are recorded at
 * upload, so the landing can reserve space and never shift layout.
 *
 * Alt text is nullable here and required at publish (LR2): an image uploaded mid-edit has no alt text
 * yet, and refusing the upload would only make the admin fill it with something untrue.
 */
export const siteMedia = pgTable(
  "site_media",
  {
    id: pk(),
    r2Key: text("r2_key").notNull(),
    mime: text("mime").$type<SiteMediaMime>().notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes").notNull(),
    alt: jsonb("alt").$type<LocalizedText>(),
    createdBy: uuid("created_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("site_media_r2_key_uidx").on(t.r2Key),
    index("site_media_created_at_idx").on(t.createdAt),
    check(
      "site_media_mime_chk",
      sql`${t.mime} in ('image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/svg+xml')`
    ),
    check("site_media_width_chk", sql`${t.width} > 0`),
    check("site_media_height_chk", sql`${t.height} > 0`),
    check("site_media_bytes_chk", sql`${t.bytes} > 0`),
  ]
)
