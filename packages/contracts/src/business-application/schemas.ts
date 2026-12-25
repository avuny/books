import { z } from "@avuny/zod"
import { TranslationMapSchema } from "../translations/schemas.js"

/**
 * The application an organization is assigned, as a tenant may read it (#1269).
 *
 * The composition is the pinned version's own rows - modes, the sections inside each mode, and
 * the module assignments inside each section - so a tenant screen and the platform editor read
 * one shape rather than two descriptions of it. `moduleKeys` are the module registry keys a
 * section assigns; turning those into navigation is not this shape's job.
 */
export const BusinessApplicationSectionSchema = z.object({
  key: z.string(),
  labelEn: z.string(),
  labelAr: z.string(),
  /**
   * Stored label translation map (#2073), read map-first with the legacy
   * `label_ar` column as fallback for `labelAr` through the switch.
   */
  labelTranslations: TranslationMapSchema.optional(),
  icon: z.string().nullable(),
  sortOrder: z.number().int(),
  moduleKeys: z.array(z.string()),
})
export type BusinessApplicationSection = z.infer<
  typeof BusinessApplicationSectionSchema
>

export const BusinessApplicationModeSchema = z.object({
  key: z.string(),
  labelEn: z.string(),
  labelAr: z.string(),
  /** Stored label translation map (#2073); see the section schema. */
  labelTranslations: TranslationMapSchema.optional(),
  icon: z.string().nullable(),
  sortOrder: z.number().int(),
  sections: z.array(BusinessApplicationSectionSchema),
})
export type BusinessApplicationMode = z.infer<
  typeof BusinessApplicationModeSchema
>

/**
 * How the assignment came to exist, and the only thing a tenant screen may say about its provenance.
 *
 * `creation` is the configured default assigned while the organization was being created (#1551);
 * `admin` is an administrator choosing it; `backfill` is the rollout that assigned existing
 * organizations. The set is closed on purpose: a value this contract does not name cannot be
 * described honestly to a tenant, so it must fail the parse instead of being reported as `admin`.
 */
export const BusinessApplicationAssignmentSourceSchema = z.enum([
  "admin",
  "backfill",
  "creation",
])
export type BusinessApplicationAssignmentSource = z.infer<
  typeof BusinessApplicationAssignmentSourceSchema
>

export const AssignedBusinessApplicationSchema = z.object({
  applicationId: z.string().uuid(),
  applicationKey: z.string(),
  /** The application's name in both languages: the screen picks the reader's, like every label below. */
  applicationNameEn: z.string(),
  applicationNameAr: z.string(),
  /**
   * Stored label translation map (#2073), read map-first with the legacy
   * `label_ar` column as fallback for `applicationNameAr` through the switch.
   */
  applicationLabelTranslations: TranslationMapSchema.optional(),
  /** The version the assignment pins, and the number the platform editor shows. */
  versionId: z.string().uuid(),
  versionNumber: z.number().int(),
  assignedAt: z.string().datetime(),
  source: BusinessApplicationAssignmentSourceSchema,
  modes: z.array(BusinessApplicationModeSchema),
})
export type AssignedBusinessApplication = z.infer<
  typeof AssignedBusinessApplicationSchema
>

export const BUSINESS_APPLICATION_NOT_ASSIGNED =
  "BUSINESS_APPLICATION_NOT_ASSIGNED" as const
