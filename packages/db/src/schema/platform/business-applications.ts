import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  foreignKey,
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
import { appTypes } from "./app-types.js"
import { organizations } from "../organization/organizations.js"
import { platformAdmins } from "./admins.js"
import type {
  BaApplicationStatus,
  BaAssignmentStatus,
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
    // Translation maps (#2073 catalog sub-slice, dual-write): non-English
    // locales only, never `en`. The `*_en` columns stay the canonical English
    // bases and the `*_ar` columns stay written alongside the maps until the
    // drop/rename slice.
    labelTranslations: jsonb("label_translations")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    descriptionTranslations: jsonb("description_translations")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    icon: text("icon").notNull(),
    status: text("status")
      .$type<BaApplicationStatus>()
      .notNull()
      .default("active"),
    createdBy: uuid("created_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    /**
     * The app type this application belongs to (#1772). Nullable because the type is
     * added above an entity that already has rows: null means "not classified yet",
     * never "belongs to no type". The type grants nothing; it constrains which
     * applications an organisation of that type may be given.
     */
    appTypeId: uuid("app_type_id").references(() => appTypes.id, {
      onDelete: "restrict",
    }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_business_applications_key").on(t.key),
    index("business_applications_status_idx").on(t.status),
    index("business_applications_app_type_idx").on(t.appTypeId),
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
    // Target of the assignment pin's composite FK: a pin must be a version of
    // the same application (#734). `id` is already unique; this only lets the FK reference the pair.
    unique("ux_business_application_versions_app_id").on(t.applicationId, t.id),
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
    // Translation map (#2073 versioned sub-slice, option A): non-English
    // locales only, never `en`. `label_en` stays the canonical English base
    // and `label_ar` stays written alongside the map until the drop/rename
    // slice. Published rows were backfilled value-preserving by the
    // migration; dual-write applies to drafts/new versions only.
    labelTranslations: jsonb("label_translations")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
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
    // Translation map (#2073 versioned sub-slice, option A): see the
    // version-mode label map above — same backfill, same dual-write rule.
    labelTranslations: jsonb("label_translations")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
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

/**
 * ORGANIZATION ASSIGNMENTS (#734). Which Business Applications an organization
 * uses and which published version each is pinned to. Platform-admin-owned: tenant
 * admins cannot edit it in V1. Entitlements and RBAC are separate and untouched.
 * The pin must be a version of the same application (composite FK); that it is
 * `published` is checked in the service in the same transaction as the write.
 * Exactly one active primary per organization is enforced by the partial unique
 * index below and re-checked in the service.
 */
export const organizationBusinessApplications = pgTable(
  "organization_business_applications",
  {
    id: pk(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => businessApplications.id, { onDelete: "restrict" }),
    pinnedVersionId: uuid("pinned_version_id").notNull(),
    /** The pin before the last change, so rollback re-pins without guessing. */
    previousPinnedVersionId: uuid("previous_pinned_version_id"),
    status: text("status")
      .$type<BaAssignmentStatus>()
      .notNull()
      .default("active"),
    isPrimary: boolean("is_primary").notNull().default(false),
    /** `backfill` for the General Business backfill, `creation` for the configured default, else `admin`. */
    source: text("source").notNull().default("admin"),
    assignedBy: uuid("assigned_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_org_business_applications_org_app").on(
      t.organizationId,
      t.applicationId
    ),
    index("org_business_applications_app_idx").on(t.applicationId),
    index("org_business_applications_pin_idx").on(t.pinnedVersionId),
    // Exactly one active primary per organization (at most one here; the
    // service guarantees at least one whenever any active assignment exists).
    uniqueIndex("ux_org_business_applications_primary")
      .on(t.organizationId)
      .where(sql`${t.isPrimary} AND ${t.status} = 'active'`),
    // A pin must belong to the same application.
    foreignKey({
      name: "fk_org_business_applications_pin_same_app",
      columns: [t.applicationId, t.pinnedVersionId],
      foreignColumns: [
        businessApplicationVersions.applicationId,
        businessApplicationVersions.id,
      ],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_org_business_applications_prev_pin_same_app",
      columns: [t.applicationId, t.previousPinnedVersionId],
      foreignColumns: [
        businessApplicationVersions.applicationId,
        businessApplicationVersions.id,
      ],
    }).onDelete("restrict"),
    check(
      "ck_org_business_applications_status",
      sql`${t.status} IN ('active', 'removed')`
    ),
    check(
      "ck_org_business_applications_source",
      sql`${t.source} IN ('admin', 'backfill', 'creation')`
    ),
    // A removed assignment cannot stay primary.
    check(
      "ck_org_business_applications_primary_active",
      sql`NOT ${t.isPrimary} OR ${t.status} = 'active'`
    ),
  ]
)
export type OrganizationBusinessApplication =
  typeof organizationBusinessApplications.$inferSelect
