import { z } from "@avuny/zod"
import { APP_MODULE_LAYOUTS } from "../app-catalog/constants.js"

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

/* ---------- lifecycle ---------- */

/** Application lifecycle. Retired is terminal; archived can return to active. */
export const BA_APPLICATION_STATUSES = ["active", "archived", "retired"] as const
export type BaApplicationStatus = (typeof BA_APPLICATION_STATUSES)[number]

/**
 * Version lifecycle (SPEC 6.2). A draft is editable; publish freezes an immutable
 * numbered version; retired versions stay readable for history and rollback.
 */
export const BA_VERSION_STATUSES = ["draft", "published", "retired"] as const
export type BaVersionStatus = (typeof BA_VERSION_STATUSES)[number]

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
  key: z.string().regex(BA_APPLICATION_KEY_PATTERN).max(BA_APPLICATION_KEY_MAX_LENGTH),
  label: BaLocalizedLabelSchema,
  description: localized(BA_DESCRIPTION_MAX_LENGTH),
  icon: iconSchema,
})
export type PlatformBaApplicationCreate = z.infer<
  typeof PlatformBaApplicationCreateSchema
>

export const PlatformBaApplicationUpdateSchema = z.object({
  label: BaLocalizedLabelSchema,
  description: localized(BA_DESCRIPTION_MAX_LENGTH),
  icon: iconSchema,
})
export type PlatformBaApplicationUpdate = z.infer<
  typeof PlatformBaApplicationUpdateSchema
>

export const PlatformBaApplicationCloneSchema = z.object({
  key: z.string().regex(BA_APPLICATION_KEY_PATTERN).max(BA_APPLICATION_KEY_MAX_LENGTH),
  label: BaLocalizedLabelSchema,
})
export type PlatformBaApplicationClone = z.infer<
  typeof PlatformBaApplicationCloneSchema
>

/* ---------- draft composition inputs ---------- */

export const BaModeUpsertSchema = z.object({
  /** Stable mode identity key inside the application. */
  key: z.string().regex(BA_MODE_KEY_PATTERN).max(BA_MODE_KEY_MAX_LENGTH),
  label: BaLocalizedLabelSchema,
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
  icon: iconSchema,
  order: z.number().int().min(0),
})
export type BaSectionUpsert = z.infer<typeof BaSectionUpsertSchema>

export const BaModuleAssignmentSchema = z.object({
  modeKey: z.string().regex(BA_MODE_KEY_PATTERN).max(BA_MODE_KEY_MAX_LENGTH),
  sectionKey: z.string().regex(BA_SECTION_KEY_PATTERN).max(BA_SECTION_KEY_MAX_LENGTH),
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
  icon: z.string(),
  status: z.enum(BA_APPLICATION_STATUSES),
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
