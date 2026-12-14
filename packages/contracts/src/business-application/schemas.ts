import { z } from "@avuny/zod"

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
  icon: z.string().nullable(),
  sortOrder: z.number().int(),
  sections: z.array(BusinessApplicationSectionSchema),
})
export type BusinessApplicationMode = z.infer<
  typeof BusinessApplicationModeSchema
>

export const AssignedBusinessApplicationSchema = z.object({
  applicationId: z.string().uuid(),
  applicationKey: z.string(),
  applicationName: z.string(),
  /** The version the assignment pins, and the number the platform editor shows. */
  versionId: z.string().uuid(),
  versionNumber: z.number().int(),
  assignedAt: z.string().datetime(),
  source: z.enum(["admin", "backfill"]),
  modes: z.array(BusinessApplicationModeSchema),
})
export type AssignedBusinessApplication = z.infer<
  typeof AssignedBusinessApplicationSchema
>

export const BUSINESS_APPLICATION_NOT_ASSIGNED =
  "BUSINESS_APPLICATION_NOT_ASSIGNED" as const
