import { sql } from "drizzle-orm"
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { pk, timestamps, timestamptz } from "../_helpers.js"
import { appCatalogSnapshots } from "../business-applications/catalog.js"
import { platformAdmins } from "./admins.js"
import type {
  BaApplicationStatus,
  BaModeLayout,
  BaModeStatus,
  BaValidationProblem,
  BaVersionStatus,
} from "@avuny/contracts/platform-admin"

/**
 * BUSINESS APPLICATIONS (#733, docs/modules/business-applications/SPEC.md section 6).
 * Platform-admin-owned configuration over the code-owned catalog in
 * `packages/contracts/src/app-catalog`. Applications, immutable published versions,
 * mode identities, per-version modes/sections and module/widget assignments.
 * Catalog snapshot generations and organization assignments are separate (#732's
 * seed slice and #734); a published version pins the snapshot it was validated
 * against in `catalogSnapshotId`.
 */

/** Stable application identity and lifecycle (SPEC 6.1). Keys are never reused. */
export const businessApplications = pgTable(
  "business_applications",
  {
    id: pk(),
    key: text("key").notNull(),
    labelEn: text("label_en").notNull(),
    labelAr: text("label_ar").notNull(),
    descriptionEn: text("description_en").notNull(),
    descriptionAr: text("description_ar").notNull(),
    icon: text("icon").notNull(),
    status: text("status")
      .$type<BaApplicationStatus>()
      .notNull()
      .default("active"),
    createdBy: uuid("created_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_business_applications_key").on(t.key),
    index("business_applications_status_idx").on(t.status),
  ]
)
export type BusinessApplication = typeof businessApplications.$inferSelect

/**
 * One row per version. A draft (version_number NULL) is editable; publish assigns
 * the next per-application number and freezes the row. Published rows are never
 * updated in place — edits clone into a new draft (SPEC 6.2).
 */
export const businessApplicationVersions = pgTable(
  "business_application_versions",
  {
    id: pk(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => businessApplications.id, { onDelete: "cascade" }),
    status: text("status").$type<BaVersionStatus>().notNull().default("draft"),
    versionNumber: integer("version_number"),
    publishReason: text("publish_reason"),
    publishedAt: timestamptz("published_at"),
    publishedBy: uuid("published_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    /** The failed publish report, when the last attempt failed (SPEC 6.2). */
    lastValidationReport: jsonb("last_validation_report").$type<
      BaValidationProblem[]
    >(),
    /**
     * The immutable catalog generation the version was validated against and
     * pinned at publish (SPEC 5.3). NULL on drafts.
     */
    catalogSnapshotId: uuid("catalog_snapshot_id").references(
      () => appCatalogSnapshots.id,
      { onDelete: "restrict" }
    ),
    ...timestamps(),
  },
  (t) => [
    index("business_application_versions_app_idx").on(t.applicationId),
    index("business_application_versions_snapshot_idx").on(t.catalogSnapshotId),
    unique("ux_business_application_versions_number").on(
      t.applicationId,
      t.versionNumber
    ),
    // At most one editable draft per application.
    uniqueIndex("ux_business_application_versions_draft")
      .on(t.applicationId)
      .where(sql`${t.status} = 'draft'`),
  ]
)
export type BusinessApplicationVersion =
  typeof businessApplicationVersions.$inferSelect

/** The seeded catalog modules an application version may compose (allow-list). */
export const businessApplicationVersionModules = pgTable(
  "business_application_version_modules",
  {
    id: pk(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => businessApplicationVersions.id, {
        onDelete: "cascade",
      }),
    moduleKey: text("module_key").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("business_application_version_modules_version_idx").on(t.versionId),
    unique("ux_ba_version_modules_key").on(t.versionId, t.moduleKey),
  ]
)
export type BusinessApplicationVersionModule =
  typeof businessApplicationVersionModules.$inferSelect

/**
 * Stable mode identities owned by the application (SPEC 6.1). Identities survive
 * version clones; a retired key is never reused.
 */
export const businessApplicationModes = pgTable(
  "business_application_modes",
  {
    id: pk(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => businessApplications.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    status: text("status").$type<BaModeStatus>().notNull().default("active"),
    ...timestamps(),
  },
  (t) => [
    index("business_application_modes_app_idx").on(t.applicationId),
    unique("ux_business_application_modes_key").on(t.applicationId, t.key),
  ]
)
export type BusinessApplicationMode =
  typeof businessApplicationModes.$inferSelect

/** Per-version mode configuration (labels, icon, order, layout, fallback). */
export const businessApplicationVersionModes = pgTable(
  "business_application_version_modes",
  {
    id: pk(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => businessApplicationVersions.id, {
        onDelete: "cascade",
      }),
    modeId: uuid("mode_id")
      .notNull()
      .references(() => businessApplicationModes.id, { onDelete: "restrict" }),
    labelEn: text("label_en").notNull(),
    labelAr: text("label_ar").notNull(),
    icon: text("icon").notNull(),
    sortOrder: integer("sort_order").notNull(),
    layout: text("layout").$type<BaModeLayout>().notNull().default("standard"),
    isDefault: boolean("is_default").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    index("business_application_version_modes_version_idx").on(t.versionId),
    unique("ux_ba_version_modes_mode").on(t.versionId, t.modeId),
  ]
)
export type BusinessApplicationVersionMode =
  typeof businessApplicationVersionModes.$inferSelect

/** Ordered sidebar sections inside one per-version mode. */
export const businessApplicationVersionSections = pgTable(
  "business_application_version_sections",
  {
    id: pk(),
    versionModeId: uuid("version_mode_id")
      .notNull()
      .references(() => businessApplicationVersionModes.id, {
        onDelete: "cascade",
      }),
    key: text("key").notNull(),
    labelEn: text("label_en").notNull(),
    labelAr: text("label_ar").notNull(),
    icon: text("icon").notNull(),
    sortOrder: integer("sort_order").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("ba_version_sections_version_mode_idx").on(t.versionModeId),
    unique("ux_ba_version_sections_key").on(t.versionModeId, t.key),
  ]
)
export type BusinessApplicationVersionSection =
  typeof businessApplicationVersionSections.$inferSelect

/** One catalog module assigned to a section with its order (SPEC 6.2). */
export const businessApplicationVersionModuleAssignments = pgTable(
  "business_application_version_module_assignments",
  {
    id: pk(),
    versionSectionId: uuid("version_section_id")
      .notNull()
      .references(() => businessApplicationVersionSections.id, {
        onDelete: "cascade",
      }),
    moduleKey: text("module_key").notNull(),
    sortOrder: integer("sort_order").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("ba_version_module_assignments_section_idx").on(t.versionSectionId),
    unique("ux_ba_version_module_assignments").on(
      t.versionSectionId,
      t.moduleKey
    ),
  ]
)
export type BusinessApplicationVersionModuleAssignment =
  typeof businessApplicationVersionModuleAssignments.$inferSelect

/** One code-owned widget placed on a per-version mode (SPEC 10). */
export const businessApplicationVersionWidgetAssignments = pgTable(
  "business_application_version_widget_assignments",
  {
    id: pk(),
    versionModeId: uuid("version_mode_id")
      .notNull()
      .references(() => businessApplicationVersionModes.id, {
        onDelete: "cascade",
      }),
    widgetKey: text("widget_key").notNull(),
    size: text("size").notNull(),
    sortOrder: integer("sort_order").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("ba_version_widget_assignments_mode_idx").on(t.versionModeId),
    unique("ux_ba_version_widget_assignments").on(t.versionModeId, t.widgetKey),
  ]
)
export type BusinessApplicationVersionWidgetAssignment =
  typeof businessApplicationVersionWidgetAssignments.$inferSelect
