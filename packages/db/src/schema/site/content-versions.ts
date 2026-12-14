import { sql } from "drizzle-orm"
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import type { SiteContentVersionStatus } from "@avuny/contracts/platform-admin"
import { pk, timestamptz, timestamps } from "../_helpers.js"
import { platformAdmins } from "../platform/admins.js"

/**
 * SITE_CONTENT_VERSIONS: the publish history (landing spec 4.1). The draft is edited as the live
 * rows; publishing writes one immutable snapshot of the resolved content here, archives the previous
 * published row, and records who published and why. Rollback publishes an earlier snapshot as a new
 * row, so in practice this table is append-only: a published snapshot is never edited, because the
 * landing build keys off `content_hash`.
 *
 * `content_hash` is not unique: republishing an unchanged snapshot is a legitimate no-op for the
 * build (same hash, no rebuild), and a rollback can reproduce an older hash as a newer row.
 */
export const siteContentVersions = pgTable(
  "site_content_versions",
  {
    id: pk(),
    status: text("status")
      .$type<SiteContentVersionStatus>()
      .notNull()
      .default("draft"),
    /** The full resolved content: pages, blocks, settings, media urls, plan cards, matrix. */
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    /** Stable hash of the normalized snapshot; the public version endpoint returns this. */
    contentHash: text("content_hash").notNull(),
    publishedAt: timestamptz("published_at"),
    publishedBy: uuid("published_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    /** Why this version was published: the admin's note, or the rollback source. */
    reason: text("reason"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("site_content_versions_one_published_uidx")
      .on(t.status)
      .where(sql`${t.status} = 'published'`),
    uniqueIndex("site_content_versions_one_draft_uidx")
      .on(t.status)
      .where(sql`${t.status} = 'draft'`),
    index("site_content_versions_hash_idx").on(t.contentHash),
    index("site_content_versions_published_at_idx").on(t.publishedAt),
    check(
      "site_content_versions_status_chk",
      sql`${t.status} in ('draft', 'published', 'archived')`
    ),
    check(
      "site_content_versions_published_fields_chk",
      sql`${t.status} <> 'published' or (${t.publishedAt} is not null and ${t.publishedBy} is not null)`
    ),
    check("site_content_versions_hash_chk", sql`length(${t.contentHash}) = 64`),
  ]
)
