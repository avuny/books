import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import type {
  LocalizedText,
  SitePageStatus,
  SiteSeo,
} from "@avuny/contracts/platform-admin"
import { pk, timestamps } from "../_helpers.js"

/**
 * LANDING SITE CONTENT (landing spec 3.2, A8-01). Admin-owned, not tenant data: there is one site
 * and every visitor sees the same published snapshot. Nothing here is scoped to an organization.
 *
 * Content is typed blocks, never free HTML. A block's `data` is jsonb validated against that block
 * type's schema in `@avuny/contracts/platform-admin` on write, which is what keeps rendering
 * consistent and safe; the database only guarantees the column holds an object.
 *
 * Localized fields are one jsonb column holding `{ en, ar }` rather than a column per locale,
 * because block data is jsonb anyway and one shape is easier to validate than two. Which locales
 * must be filled is publish validation (LR1), not a column constraint: a draft may be half
 * translated.
 */

/** SITE_PAGES: the pages of the site (home, pricing, features, contact, legal). */
export const sitePages = pgTable(
  "site_pages",
  {
    id: pk(),
    /** Stable key the build and internal links use, independent of the slug in each locale. */
    key: text("key").notNull(),
    status: text("status")
      .$type<SitePageStatus>()
      .notNull()
      .default("draft"),
    /** The path per locale, e.g. `{ "en": "/pricing", "ar": "/ar/pricing" }`. */
    slug: jsonb("slug").$type<LocalizedText>().notNull(),
    /** Title, description and og image per locale. */
    seo: jsonb("seo").$type<SiteSeo>(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("site_pages_key_uidx").on(t.key),
    index("site_pages_status_idx").on(t.status),
    check("site_pages_key_format_chk", sql`${t.key} ~ '^[a-z][a-z0-9-]*$'`),
    check(
      "site_pages_status_chk",
      sql`${t.status} in ('draft', 'published', 'archived')`
    ),
  ]
)

/** SITE_BLOCKS: the ordered blocks of one page. */
export const siteBlocks = pgTable(
  "site_blocks",
  {
    id: pk(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => sitePages.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /**
     * One of the block types in landing spec 3.3 (`hero`, `pricing`, `faq`, ...). Deliberately not a
     * database enum: the set is owned by the contracts package, so a new block type is a code change
     * and an unknown type is refused there rather than by a migration.
     */
    type: text("type").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    isVisible: boolean("is_visible").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("site_blocks_page_position_uidx").on(t.pageId, t.position),
    check("site_blocks_position_chk", sql`${t.position} >= 0`),
    check("site_blocks_type_format_chk", sql`${t.type} ~ '^[a-z][a-z0-9_]*$'`),
  ]
)

/**
 * SITE_SETTINGS: global texts (nav items, footer, social links, contact email, legal links, brand
 * name, default CTA targets). One row per settings group keyed by `key`, not one wide table, so a new
 * group is data rather than a migration. `data` is validated against the settings schema in the
 * contracts package, the same way block data is.
 */
export const siteSettings = pgTable(
  "site_settings",
  {
    id: pk(),
    key: text("key").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("site_settings_key_uidx").on(t.key),
    check("site_settings_key_format_chk", sql`${t.key} ~ '^[a-z][a-z0-9_]*$'`),
  ]
)
