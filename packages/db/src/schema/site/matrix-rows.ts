import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import { pk, timestamps } from "../_helpers.js"

/**
 * SITE_MATRIX_ROWS: which catalog entries appear in the public comparison table, in which group and
 * order (landing spec 3.2). A row references a catalog key rather than copying its display name, so
 * the matrix shows the catalog's own localized names and follows a rename.
 *
 * `is_public` lets the admin keep a row configured but hidden while a module is still unannounced.
 * Whether the referenced key exists is checked at publish (LR4), not by a foreign key: catalog keys
 * are seeded rows in three different tables (`catalog_modules`, `catalog_features`,
 * `catalog_limits`), so no single reference can express it.
 */
export const siteMatrixRows = pgTable(
  "site_matrix_rows",
  {
    id: pk(),
    /** Catalog key such as `inventory.stock_movements`. */
    catalogKey: text("catalog_key").notNull(),
    /** Group heading the row appears under, e.g. `inventory`. */
    group: text("group").notNull(),
    position: integer("position").notNull(),
    isPublic: boolean("is_public").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("site_matrix_rows_catalog_key_uidx").on(t.catalogKey),
    index("site_matrix_rows_group_position_idx").on(t.group, t.position),
    check("site_matrix_rows_position_chk", sql`${t.position} >= 0`),
    check(
      "site_matrix_rows_key_format_chk",
      sql`${t.catalogKey} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)*$'`
    ),
    check("site_matrix_rows_group_format_chk", sql`${t.group} ~ '^[a-z][a-z0-9_]*$'`),
  ]
)
