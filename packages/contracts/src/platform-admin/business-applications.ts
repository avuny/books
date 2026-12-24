import { z } from "@avuny/zod"
import { APP_MODULE_LAYOUTS } from "../app-catalog/constants.js"
import { BusinessApplicationAssignmentSourceSchema } from "../business-application/schemas.js"
import { TranslationWriteMapSchema } from "../translations/schemas.js"

/**
 * Business Application editor (#733, SPEC sections 3, 6 and 7). Platform-admin-owned
 * configuration over the code-owned catalog in `app-catalog`: applications, immutable
 * published versions, modes, sections and module/widget assignments. The editor never
 * creates routes, permissions, products, handlers or widgets (SPEC 2.1); it selects
 * registered catalog keys.
 */

/* ---------- identity patterns ---------- */

/** Application keys are stable lower-kebab, never reused after retirement (SPEC 6.1). */
export const BA_APPLICATION_KEY_PATTERN = /^[a-z][a-z0-9-]*$/
export const BA_APPLICATION_KEY_MAX_LENGTH = 60

/** Mode and section keys are stable per application/version, lower-kebab. */
export const BA_MODE_KEY_PATTERN = /^[a-z][a-z0-9-]*$/
export const BA_MODE_KEY_MAX_LENGTH = 60
export const BA_SECTION_KEY_PATTERN = /^[a-z][a-z0-9-]*$/
export const BA_SECTION_KEY_MAX_LENGTH = 60

export const BA_LABEL_MAX_LENGTH = 80
export const BA_DESCRIPTION_MAX_LENGTH = 280

/**
 * Key of the General Business application the existing-organization backfill
 * pins (BA-D1). The application and its published version are created through
 * the platform editor; the backfill refuses to run without them.
 */
export const BA_GENERAL_BUSINESS_KEY = "general-business"

/* ---------- lifecycle ---------- */

/** Application lifecycle. Retired is terminal; archived can return to active. */
export const BA_APPLICATION_STATUSES = [
  "active",
  "archived",
  "retired",
] as const
export type BaApplicationStatus = (typeof BA_APPLICATION_STATUSES)[number]

/**
 * Version lifecycle (SPEC 6.2). A draft is editable; publish freezes an immutable
 * numbered version; retired versions stay readable for history and rollback.
 */
export const BA_VERSION_STATUSES = ["draft", "published", "retired"] as const
export type BaVersionStatus = (typeof BA_VERSION_STATUSES)[number]

/**
 * Organization assignment lifecycle (#734, SPEC 6.4). An assignment is `active`
 * while the organization uses the application, `removed` once an admin ends it.
 * Removed rows stay for history and rollback; only active rows count toward the
 * one-primary rule.
 */
export const BA_ASSIGNMENT_STATUSES = ["active", "removed"] as const
export type BaAssignmentStatus = (typeof BA_ASSIGNMENT_STATUSES)[number]

/** Mode identity lifecycle. Retired mode keys are never reused (SPEC 6.1). */
export const BA_MODE_STATUSES = ["active", "retired"] as const
export type BaModeStatus = (typeof BA_MODE_STATUSES)[number]

/** Mode layouts mirror the catalog layouts (standard or special such as pos). */
export const BA_MODE_LAYOUTS = APP_MODULE_LAYOUTS
export type BaModeLayout = (typeof BA_MODE_LAYOUTS)[number]

/* ---------- error codes ---------- */

export const PlatformBusinessApplicationErrorCode = {
  APPLICATION_NOT_FOUND: "APPLICATION_NOT_FOUND",
  APPLICATION_KEY_TAKEN: "APPLICATION_KEY_TAKEN",
  APPLICATION_RETIRED: "APPLICATION_RETIRED",
  VERSION_NOT_FOUND: "VERSION_NOT_FOUND",
  NO_EDITABLE_DRAFT: "NO_EDITABLE_DRAFT",
  VERSION_NOT_DRAFT: "VERSION_NOT_DRAFT",
  VERSION_NOT_PUBLISHED: "VERSION_NOT_PUBLISHED",
  REVERT_SOURCE_NOT_PUBLISHED: "REVERT_SOURCE_NOT_PUBLISHED",
  DRAFT_EXISTS: "DRAFT_EXISTS",
  MODE_NOT_FOUND: "MODE_NOT_FOUND",
  MODE_KEY_TAKEN: "MODE_KEY_TAKEN",
  MODE_KEY_RETIRED: "MODE_KEY_RETIRED",
  SECTION_NOT_FOUND: "SECTION_NOT_FOUND",
  SECTION_KEY_TAKEN: "SECTION_KEY_TAKEN",
  ASSIGNMENT_NOT_FOUND: "ASSIGNMENT_NOT_FOUND",
  UNKNOWN_MODULE_KEY: "UNKNOWN_MODULE_KEY",
  MODULE_NOT_IN_ALLOW_LIST: "MODULE_NOT_IN_ALLOW_LIST",
  UNKNOWN_WIDGET_KEY: "UNKNOWN_WIDGET_KEY",
  WIDGET_SIZE_UNSUPPORTED: "WIDGET_SIZE_UNSUPPORTED",
  PUBLISH_VALIDATION_FAILED: "PUBLISH_VALIDATION_FAILED",
  CATALOG_SNAPSHOT_MISSING: "CATALOG_SNAPSHOT_MISSING",
  ORGANIZATION_NOT_FOUND: "ORGANIZATION_NOT_FOUND",
  APPLICATION_NOT_ASSIGNABLE: "APPLICATION_NOT_ASSIGNABLE",
  ORG_ASSIGNMENT_NOT_FOUND: "ORG_ASSIGNMENT_NOT_FOUND",
  PRIMARY_REQUIRED: "PRIMARY_REQUIRED",
  NO_PREVIOUS_PIN: "NO_PREVIOUS_PIN",
  GENERAL_BUSINESS_NOT_PUBLISHED: "GENERAL_BUSINESS_NOT_PUBLISHED",
  /** The application belongs to another app type than the organisation (#1772). */
  APPLICATION_TYPE_MISMATCH: "APPLICATION_TYPE_MISMATCH",
  /** The app type named on create/update does not exist (#1772). */
  APP_TYPE_NOT_FOUND: "APP_TYPE_NOT_FOUND",
  /** An inactive app type cannot be given to an application (#1772). */
  APP_TYPE_INACTIVE: "APP_TYPE_INACTIVE",
} as const
export type PlatformBusinessApplicationErrorCode =
  (typeof PlatformBusinessApplicationErrorCode)[keyof typeof PlatformBusinessApplicationErrorCode]

/* ---------- shared atoms ---------- */

const localized = (max: number) =>
  z.object({
    en: z.string().trim().min(1).max(max),
    ar: z.string().trim().min(1).max(max),
  })

export const BaLocalizedLabelSchema = localized(BA_LABEL_MAX_LENGTH)
export type BaLocalizedLabel = z.infer<typeof BaLocalizedLabelSchema>

const iconSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z][a-z0-9-]*$/, "icon must be a lower-kebab icon key")

/* ---------- application inputs ---------- */

export const PlatformBaApplicationCreateSchema = z.object({
  key: z
    .string()
    .regex(BA_APPLICATION_KEY_PATTERN)
    .max(BA_APPLICATION_KEY_MAX_LENGTH),
  label: BaLocalizedLabelSchema,
  description: localized(BA_DESCRIPTION_MAX_LENGTH),
  /**
   * Translation maps (#2073 dual-write): non-English locales; `en` in a write
   * map means the English base. Optional for older clients; when sent they
   * must agree with `label`/`description`, and the legacy `*_ar` columns stay
   * written alongside them.
   */
  labelTranslations: TranslationWriteMapSchema.optional(),
  descriptionTranslations: TranslationWriteMapSchema.optional(),
  icon: iconSchema,
  /**
   * The app type this application sits inside (#1772). Optional: omitted or
   * null means "not classified yet", never "belongs to no type".
   */
  appTypeId: z.string().uuid().nullable().optional(),
})
export type PlatformBaApplicationCreate = z.infer<
  typeof PlatformBaApplicationCreateSchema
>

export const PlatformBaApplicationUpdateSchema = z.object({
  label: BaLocalizedLabelSchema,
  description: localized(BA_DESCRIPTION_MAX_LENGTH),
  labelTranslations: TranslationWriteMapSchema.optional(),
  descriptionTranslations: TranslationWriteMapSchema.optional(),
  icon: iconSchema,
  /**
   * The app type this application sits inside (#1772). Omitted leaves the
   * current type alone; null clears it back to "not classified yet".
   */
  appTypeId: z.string().uuid().nullable().optional(),
})
export type PlatformBaApplicationUpdate = z.infer<
  typeof PlatformBaApplicationUpdateSchema
>

export const PlatformBaApplicationCloneSchema = z.object({
  key: z
    .string()
    .regex(BA_APPLICATION_KEY_PATTERN)
    .max(BA_APPLICATION_KEY_MAX_LENGTH),
  label: BaLocalizedLabelSchema,
  /** The clone's label map (#2073); the description map is copied from the source. */
  labelTranslations: TranslationWriteMapSchema.optional(),
})
export type PlatformBaApplicationClone = z.infer<
  typeof PlatformBaApplicationCloneSchema
>

/* ---------- draft composition inputs ---------- */

export const BaModeUpsertSchema = z.object({
  /** Stable mode identity key inside the application. */
  key: z.string().regex(BA_MODE_KEY_PATTERN).max(BA_MODE_KEY_MAX_LENGTH),
  label: BaLocalizedLabelSchema,
  /**
   * Versioned label translation map (#2073 dual-write): non-English locales;
   * `en` in a write map means the English base. Optional for older clients;
   * when sent it must agree with `label`, and the legacy `label_ar` column
   * stays written alongside it. Dual-write applies to drafts/new versions
   * only; published rows are never edited.
   */
  labelTranslations: TranslationWriteMapSchema.optional(),
  icon: iconSchema,
  order: z.number().int().min(0),
  layout: z.enum(BA_MODE_LAYOUTS),
  /** Exactly one mode per version is the default/fallback (SPEC 6.2). */
  isDefault: z.boolean().default(false),
})
export type BaModeUpsert = z.infer<typeof BaModeUpsertSchema>

export const BaSectionUpsertSchema = z.object({
  modeKey: z.string().regex(BA_MODE_KEY_PATTERN).max(BA_MODE_KEY_MAX_LENGTH),
  key: z.string().regex(BA_SECTION_KEY_PATTERN).max(BA_SECTION_KEY_MAX_LENGTH),
  label: BaLocalizedLabelSchema,
  /** Versioned label translation map (#2073); see `BaModeUpsertSchema`. */
  labelTranslations: TranslationWriteMapSchema.optional(),
  icon: iconSchema,
  order: z.number().int().min(0),
})
export type BaSectionUpsert = z.infer<typeof BaSectionUpsertSchema>

export const BaModuleAssignmentSchema = z.object({
  modeKey: z.string().regex(BA_MODE_KEY_PATTERN).max(BA_MODE_KEY_MAX_LENGTH),
  sectionKey: z
    .string()
    .regex(BA_SECTION_KEY_PATTERN)
    .max(BA_SECTION_KEY_MAX_LENGTH),
  /** Code-owned application-module catalog key (general.items). */
  moduleKey: z.string().min(1).max(100),
  order: z.number().int().min(0),
})
export type BaModuleAssignment = z.infer<typeof BaModuleAssignmentSchema>

export const BaWidgetAssignmentSchema = z.object({
  modeKey: z.string().regex(BA_MODE_KEY_PATTERN).max(BA_MODE_KEY_MAX_LENGTH),
  /** Code-owned widget catalog key (dashboard.income). */
  widgetKey: z.string().min(1).max(100),
  order: z.number().int().min(0),
  /** One of the sizes the widget catalog entry supports. */
  size: z.string().min(1).max(20),
})
export type BaWidgetAssignment = z.infer<typeof BaWidgetAssignmentSchema>

export const PlatformBaPublishSchema = z.object({
  reason: z.string().trim().min(1).max(500),
})
export type PlatformBaPublish = z.infer<typeof PlatformBaPublishSchema>

/* ---------- read DTOs ---------- */

export const BaApplicationSummarySchema = z.object({
  id: z.string().uuid(),
  key: z.string(),
  label: BaLocalizedLabelSchema,
  description: localized(BA_DESCRIPTION_MAX_LENGTH),
  /** Stored translation maps (#2073); the service always emits them. */
  labelTranslations: TranslationWriteMapSchema.optional(),
  descriptionTranslations: TranslationWriteMapSchema.optional(),
  icon: z.string(),
  status: z.enum(BA_APPLICATION_STATUSES),
  /** The app type this application sits inside; null is "not classified yet" (#1772). */
  appTypeId: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type BaApplicationSummary = z.infer<typeof BaApplicationSummarySchema>

export const BaVersionSummarySchema = z.object({
  id: z.string().uuid(),
  applicationId: z.string().uuid(),
  status: z.enum(BA_VERSION_STATUSES),
  /** Null while the version is still a draft. */
  versionNumber: z.number().int().nullable(),
  publishReason: z.string().nullable(),
  publishedAt: z.string().nullable(),
  publishedBy: z.string().nullable(),
  /**
   * The immutable catalog generation the version was validated against and
   * pinned at publish (SPEC 5.3). Null while the version is still a draft.
   */
  catalogSnapshotId: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type BaVersionSummary = z.infer<typeof BaVersionSummarySchema>

/** One validation problem from a publish attempt (SPEC 6.2 validation report). */
export const BaValidationProblemSchema = z.object({
  path: z.string(),
  problem: z.string(),
})
export type BaValidationProblem = z.infer<typeof BaValidationProblemSchema>

export const BaVersionModeSchema = BaModeUpsertSchema.extend({
  /** The mode identity this row configures (identities survive clones). */
  retired: z.boolean(),
})
export type BaVersionMode = z.infer<typeof BaVersionModeSchema>

export const BaVersionDetailSchema = BaVersionSummarySchema.extend({
  moduleKeys: z.array(z.string()),
  modes: z.array(BaVersionModeSchema),
  sections: z.array(BaSectionUpsertSchema),
  moduleAssignments: z.array(BaModuleAssignmentSchema),
  widgetAssignments: z.array(BaWidgetAssignmentSchema),
  /** The failed publish report, when the last attempt failed. */
  lastValidationReport: z.array(BaValidationProblemSchema).nullable(),
})
export type BaVersionDetail = z.infer<typeof BaVersionDetailSchema>

/* ---------- publish validation (SPEC 6.2) ---------- */

import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
} from "../app-catalog/catalog.js"
import type {
  AppModuleCatalogEntry,
  AppWidgetCatalogEntry,
} from "../app-catalog/types.js"

/** The draft composition the validator checks. Keys are the stable mode/section keys. */
export interface BaVersionComposition {
  moduleKeys: readonly string[]
  modes: readonly {
    key: string
    isDefault: boolean
    retired: boolean
    /**
     * The mode's layout (#624 criterion 1). Absent reads as `standard`: the
     * column is NOT NULL with a standard default, so only a composition built
     * by hand or stored before layouts were validated can omit it.
     */
    layout?: BaModeLayout
  }[]
  sections: readonly { modeKey: string; key: string }[]
  moduleAssignments: readonly {
    modeKey: string
    sectionKey: string
    moduleKey: string
  }[]
  widgetAssignments: readonly {
    modeKey: string
    widgetKey: string
    size: string
  }[]
}

/**
 * Folds a catalog-snapshot ROW's status into its entry payload (#733, SPEC 5.3
 * rule 6). The row is the source of truth for status: a key carried forward
 * after removal from code is `retired` in its row while the payload still
 * says `released` (that is how code defined it when it shipped). The payload
 * is the source for everything else.
 */
export function withSnapshotRowStatus<T extends { status: string }>(
  entry: T,
  rowStatus: T["status"]
): T {
  return { ...entry, status: rowStatus }
}

/**
 * Validates a full draft composition against a catalog (SPEC 6.2,
 * issue #733 scope 8). At publish time the catalog is the pinned snapshot
 * generation (SPEC 5.3); the editor validates against the live code catalog
 * while composing. Returns every problem; an empty list publishes.
 */
export function validateBaVersionComposition(
  composition: BaVersionComposition,
  modules: readonly AppModuleCatalogEntry[] = APP_MODULE_CATALOG,
  widgets: readonly AppWidgetCatalogEntry[] = APP_WIDGET_CATALOG
): BaValidationProblem[] {
  const out: BaValidationProblem[] = []
  const moduleByKey = new Map(modules.map((m) => [m.key, m]))
  const widgetByKey = new Map(widgets.map((w) => [w.key, w]))

  for (const key of composition.moduleKeys) {
    if (!moduleByKey.has(key))
      out.push({
        path: `allow-list:${key}`,
        problem: "unknown catalog module key",
      })
  }

  if (composition.modes.length === 0)
    out.push({ path: "modes", problem: "a version needs at least one mode" })

  const activeModes = composition.modes.filter((m) => !m.retired)
  const modeLayoutByKey = new Map<string, BaModeLayout>(
    composition.modes.map((m) => [m.key, m.layout ?? "standard"])
  )
  const modeKeys = new Set<string>()
  for (const mode of composition.modes) {
    if (modeKeys.has(mode.key))
      out.push({ path: `mode:${mode.key}`, problem: "duplicate mode key" })
    modeKeys.add(mode.key)
  }
  const defaults = activeModes.filter((m) => m.isDefault)
  if (activeModes.length > 0 && defaults.length === 0)
    out.push({ path: "modes", problem: "no default/fallback mode is set" })
  if (defaults.length > 1)
    out.push({
      path: "modes",
      problem: `more than one default mode (${defaults.map((m) => m.key).join(", ")})`,
    })
  for (const d of defaults) {
    if (d.retired)
      out.push({
        path: `mode:${d.key}`,
        problem: "a retired mode cannot be the fallback",
      })
    // A specialized layout is entered deliberately, never inferred (#624
    // criterion 1). The workspace resolver already refuses to fall back into a
    // POS register (#622 slice 4); refusing the composition at publish is what
    // keeps a version from depending on that correction at request time.
    const layout = modeLayoutByKey.get(d.key) ?? "standard"
    if (layout !== "standard")
      out.push({
        path: `mode:${d.key}`,
        problem: `a ${layout} mode cannot be the fallback`,
      })
  }

  const sectionsByMode = new Map<string, Set<string>>()
  const sectionHasAssignment = new Set<string>()
  for (const s of composition.sections) {
    if (!modeKeys.has(s.modeKey)) {
      out.push({
        path: `section:${s.modeKey}/${s.key}`,
        problem: `section names an unknown mode ${s.modeKey}`,
      })
      continue
    }
    const seen = sectionsByMode.get(s.modeKey) ?? new Set<string>()
    if (seen.has(s.key))
      out.push({
        path: `section:${s.modeKey}/${s.key}`,
        problem: "duplicate section key in the mode",
      })
    seen.add(s.key)
    sectionsByMode.set(s.modeKey, seen)
  }

  const assignedInMode = new Map<string, Set<string>>()
  for (const a of composition.moduleAssignments) {
    const path = `module:${a.modeKey}/${a.sectionKey}/${a.moduleKey}`
    const sections = sectionsByMode.get(a.modeKey)
    if (!sections?.has(a.sectionKey)) {
      out.push({ path, problem: "assignment names an unknown section" })
      continue
    }
    sectionHasAssignment.add(`${a.modeKey}/${a.sectionKey}`)
    const entry = moduleByKey.get(a.moduleKey)
    if (!entry) {
      out.push({ path, problem: "unknown catalog module key" })
      continue
    }
    if (entry.status === "retired")
      out.push({ path, problem: "a retired catalog module cannot publish" })
    // Readiness is per platform and a web-only (or mobile-only) entry is legitimate;
    // only an entry ready on neither platform can never resolve anywhere, so composing
    // it publishes a destination no client can open (#625 criterion 2, TEST-PLAN §3).
    if (!entry.ready.web && !entry.ready.mobile)
      out.push({
        path,
        problem: "a catalog module ready on no platform cannot publish",
      })
    if (!composition.moduleKeys.includes(a.moduleKey))
      out.push({
        path,
        problem: "module is outside the application allow-list",
      })
    // The entry must support the layout of the mode it is composed into
    // (#624 criterion 1: a POS assignment cannot publish unless the catalog
    // entry supports it). An entry with no `layouts` supports standard only, so
    // a standard page cannot be dropped into a register and a register page
    // cannot be dropped into a standard mode.
    const modeLayout = modeLayoutByKey.get(a.modeKey) ?? "standard"
    const supportedLayouts = entry.layouts ?? ["standard"]
    if (!supportedLayouts.includes(modeLayout))
      out.push({
        path,
        problem: `the catalog entry supports the ${supportedLayouts.join(
          ", "
        )} layout but the mode's layout is ${modeLayout}`,
      })
    const inMode = assignedInMode.get(a.modeKey) ?? new Set<string>()
    if (inMode.has(a.moduleKey))
      out.push({
        path,
        problem:
          "module appears twice in one mode; duplicates are only allowed across modes",
      })
    inMode.add(a.moduleKey)
    assignedInMode.set(a.modeKey, inMode)
  }

  for (const s of composition.sections) {
    if (
      modeKeys.has(s.modeKey) &&
      !sectionHasAssignment.has(`${s.modeKey}/${s.key}`)
    )
      out.push({
        path: `section:${s.modeKey}/${s.key}`,
        problem: "orphan section: no module is assigned to it",
      })
  }

  for (const w of composition.widgetAssignments) {
    const path = `widget:${w.modeKey}/${w.widgetKey}`
    if (!modeKeys.has(w.modeKey)) {
      out.push({ path, problem: `widget names an unknown mode ${w.modeKey}` })
      continue
    }
    const entry = widgetByKey.get(w.widgetKey)
    if (!entry) {
      out.push({ path, problem: "unknown catalog widget key" })
      continue
    }
    if (entry.status === "retired")
      out.push({ path, problem: "a retired catalog widget cannot publish" })
    if (!entry.ready.web && !entry.ready.mobile)
      out.push({
        path,
        problem: "a catalog widget ready on no platform cannot publish",
      })
    if (!(entry.sizes as readonly string[]).includes(w.size))
      out.push({
        path,
        problem: `size ${w.size} is not supported by the widget (supports ${entry.sizes.join(", ")})`,
      })
  }

  return out
}

/* ---------- organization assignments (#734) ---------- */

/** Assign an application to an organization, or move its pin (same call). */
export const PlatformBaOrgAssignmentUpsertSchema = z.object({
  /** A published version of the application. Drafts and retired versions are refused. */
  versionId: z.string().uuid(),
  /** Make this the organization's primary application. The first assignment is primary by default. */
  makePrimary: z.boolean().optional(),
})
export type PlatformBaOrgAssignmentUpsert = z.infer<
  typeof PlatformBaOrgAssignmentUpsertSchema
>

export const BaOrgAssignmentSummarySchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  applicationId: z.string().uuid(),
  applicationKey: z.string(),
  pinnedVersionId: z.string().uuid(),
  pinnedVersionNumber: z.number().int().nullable(),
  previousPinnedVersionId: z.string().uuid().nullable(),
  status: z.enum(BA_ASSIGNMENT_STATUSES),
  isPrimary: z.boolean(),
  /** The stored origin. One definition for the tenant read and the platform console (#1568). */
  source: BusinessApplicationAssignmentSourceSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type BaOrgAssignmentSummary = z.infer<
  typeof BaOrgAssignmentSummarySchema
>

export const BaOrgAssignmentListSchema = z.object({
  assignments: z.array(BaOrgAssignmentSummarySchema),
})
export type BaOrgAssignmentList = z.infer<typeof BaOrgAssignmentListSchema>

/* ---------- rollout: preview, migrate, rollback (#734) ---------- */

export const BaRolloutAffectedOrgSchema = z.object({
  organizationId: z.string().uuid(),
  organizationCode: z.string(),
  organizationName: z.string(),
  isPrimary: z.boolean(),
  currentVersionId: z.string().uuid(),
  currentVersionNumber: z.number().int().nullable(),
  currentVersionStatus: z.enum(BA_VERSION_STATUSES),
  /** The current pin is retired: the organization runs a version that can no longer be re-published. */
  stale: z.boolean(),
  /** Mode keys the current pin has and the target version does not. */
  removedModeKeys: z.array(z.string()),
})
export type BaRolloutAffectedOrg = z.infer<typeof BaRolloutAffectedOrgSchema>

export const BaRolloutPreviewSchema = z.object({
  applicationId: z.string().uuid(),
  targetVersionId: z.string().uuid(),
  targetVersionNumber: z.number().int().nullable(),
  /** Active assignments that would move to the target version. */
  affected: z.array(BaRolloutAffectedOrgSchema),
  /** Active assignments already on the target version. */
  alreadyOnTarget: z.number().int(),
})
export type BaRolloutPreview = z.infer<typeof BaRolloutPreviewSchema>

export const PlatformBaMigrateSchema = z.object({
  /** Only these organizations. Omit to migrate every affected organization. */
  organizationIds: z.array(z.string().uuid()).max(500).optional(),
  /** Report what would change without writing anything. */
  dryRun: z.boolean().default(false),
})
export type PlatformBaMigrate = z.infer<typeof PlatformBaMigrateSchema>

export const BaMigrateResultSchema = z.object({
  dryRun: z.boolean(),
  targetVersionId: z.string().uuid(),
  migrated: z.array(
    z.object({
      organizationId: z.string().uuid(),
      fromVersionId: z.string().uuid(),
      toVersionId: z.string().uuid(),
    })
  ),
  skipped: z.array(
    z.object({ organizationId: z.string().uuid(), reason: z.string() })
  ),
})
export type BaMigrateResult = z.infer<typeof BaMigrateResultSchema>

/* ---------- General Business backfill (#734, BA-D1) ---------- */

export const BaBackfillReportSchema = z.object({
  dryRun: z.boolean(),
  applicationKey: z.string(),
  versionId: z.string().uuid(),
  versionNumber: z.number().int().nullable(),
  /** Organizations with no assignment at all: the only ones the backfill touches. */
  eligibleOrganizationIds: z.array(z.string().uuid()),
  /** Applied this run (always 0 on a dry run). */
  assigned: z.number().int(),
  /** Organizations that already have any assignment row. Never changed. */
  skippedWithAssignments: z.number().int(),
})
export type BaBackfillReport = z.infer<typeof BaBackfillReportSchema>

export const BaBackfillRollbackReportSchema = z.object({
  dryRun: z.boolean(),
  /** Backfill rows that were still untouched and are (or would be) removed. */
  removableOrganizationIds: z.array(z.string().uuid()),
  removed: z.number().int(),
  /** Backfill rows an admin changed since (re-pinned, other apps added): left alone. */
  keptModified: z.number().int(),
})
export type BaBackfillRollbackReport = z.infer<
  typeof BaBackfillRollbackReportSchema
>

/* ---------- Organization type fill (#2022) ---------- */

export const BaTypeFillReportSchema = z.object({
  dryRun: z.boolean(),
  /**
   * Organizations with a null `app_type_id` whose own active assignments carry exactly one type:
   * the only ones this run fills.
   */
  eligibleOrganizationIds: z.array(z.string().uuid()),
  /** Filled this run (always 0 on a dry run). */
  filled: z.number().int(),
  /**
   * Null type and no active assignment at all: the assignment backfill's business, not this one's.
   */
  skippedNoAssignment: z.number().int(),
  /**
   * Null type whose assigned application is itself unclassified. Nothing to adopt, so the
   * organisation stays null and the existing warnings still describe it correctly.
   */
  skippedApplicationUntyped: z.number().int(),
  /**
   * Null type with active assignments carrying more than one type. Reported, never resolved:
   * choosing between them is an admin decision this run has no standing to make.
   */
  skippedAmbiguous: z.number().int(),
})
export type BaTypeFillReport = z.infer<typeof BaTypeFillReportSchema>
