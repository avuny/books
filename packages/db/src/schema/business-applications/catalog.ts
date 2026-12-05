import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { pk, timestamps } from "../_helpers.js"

/**
 * APP CATALOG SNAPSHOTS (Business Applications SPEC 5.3). The code-owned
 * application-module and widget catalogs
 * (`packages/contracts/src/app-catalog/`) are synchronized into immutable
 * database generations by the seed:
 *
 * - Each seed computes the deterministic catalog version
 *   (`appCatalogVersion`); an unchanged version is idempotent and creates no
 *   row.
 * - A changed catalog creates a NEW immutable snapshot generation and moves
 *   the current pointer (`is_current`). Older generations are never edited.
 * - A key removed from code stays in historical snapshots and is carried into
 *   the new generation with status `retired`, so new drafts cannot select it
 *   and published references stay diagnosable (SPEC 5.3 rule 6). It is never
 *   hard-deleted.
 * - The seed never touches Business Applications, drafts, published versions,
 *   modes, sections, assignments or org assignments (SPEC 5.3 rule 5): those
 *   are admin-owned tables this schema does not define, and the sync writes
 *   only the three tables below.
 */

/** APP_CATALOG_SNAPSHOTS: one immutable row per catalog generation. */
export const appCatalogSnapshots = pgTable(
  "app_catalog_snapshots",
  {
    id: pk(),
    /** Deterministic `appCatalogVersion()` hash of the complete code catalog. */
    version: text("version").notNull(),
    moduleCount: integer("module_count").notNull(),
    widgetCount: integer("widget_count").notNull(),
    /** Exactly one generation is current (partial unique index below). */
    isCurrent: boolean("is_current").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("app_catalog_snapshots_version_uidx").on(t.version),
    uniqueIndex("app_catalog_snapshots_current_uidx")
      .on(t.isCurrent)
      .where(sql`${t.isCurrent}`),
  ]
)

/** One application-module entry inside one snapshot generation. */
export const appCatalogSnapshotModules = pgTable(
  "app_catalog_snapshot_modules",
  {
    id: pk(),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => appCatalogSnapshots.id, { onDelete: "restrict" }),
    /** Stable namespaced catalog key (general.items). */
    key: text("key").notNull(),
    /**
     * `released` while code ships the entry; `retired` when a later snapshot
     * carried it forward after removal from code.
     */
    status: text("status").notNull(),
    /** The complete serializable catalog entry as code defined it. */
    entry: jsonb("entry").notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("app_catalog_snapshot_modules_key_uidx").on(
      t.snapshotId,
      t.key
    ),
    check(
      "app_catalog_snapshot_modules_status_chk",
      sql`${t.status} in ('released', 'retired')`
    ),
  ]
)

/** One widget entry inside one snapshot generation. */
export const appCatalogSnapshotWidgets = pgTable(
  "app_catalog_snapshot_widgets",
  {
    id: pk(),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => appCatalogSnapshots.id, { onDelete: "restrict" }),
    key: text("key").notNull(),
    status: text("status").notNull(),
    entry: jsonb("entry").notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("app_catalog_snapshot_widgets_key_uidx").on(
      t.snapshotId,
      t.key
    ),
    check(
      "app_catalog_snapshot_widgets_status_chk",
      sql`${t.status} in ('released', 'retired')`
    ),
  ]
)
