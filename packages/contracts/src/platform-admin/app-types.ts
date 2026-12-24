import { z } from "@avuny/zod"
import { TranslationWriteMapSchema } from "../translations/schemas.js"

/**
 * APP TYPES (#1772). The category a business application belongs to: ERP, GYM, Dental.
 *
 * Two layers, and they are not interchangeable: an **app type** is the category, a
 * **business application** sits inside a type and is the versioned, assignable thing an
 * organisation is given, and a **mode** belongs to an application and lists the modules it
 * surfaces. The type constrains which application an organisation may be given; it grants
 * nothing - the plan grants modules.
 *
 * There is no "business application type". That would be a third name for the second
 * concept, and the next person would build against the wrong one.
 */

/* ---------- identity ---------- */

/** Type keys are stable lower-kebab. A key is the identity and is never reused. */
export const APP_TYPE_KEY_PATTERN = /^[a-z][a-z0-9-]*$/
export const APP_TYPE_KEY_MAX_LENGTH = 40
export const APP_TYPE_NAME_MAX_LENGTH = 80

/**
 * The three types the deploy seed creates. They are rows, not an enum: an admin can add
 * a fourth, and renaming a type changes its names, never its code.
 */
export const APP_TYPE_SEEDS = [
  {
    key: "erp",
    nameEn: "ERP",
    nameAr: "تخطيط موارد المؤسسات",
    nameTranslations: { ar: "تخطيط موارد المؤسسات" },
  },
  {
    key: "gym",
    nameEn: "GYM",
    nameAr: "نادٍ رياضي",
    nameTranslations: { ar: "نادٍ رياضي" },
  },
  {
    key: "dental",
    nameEn: "Dental",
    nameAr: "عيادة أسنان",
    nameTranslations: { ar: "عيادة أسنان" },
  },
] as const

export type AppTypeSeedKey = (typeof APP_TYPE_SEEDS)[number]["key"]

/** The type the seeded General Business application belongs to (BA-D1, #1772). */
export const APP_TYPE_ERP_KEY: AppTypeSeedKey = "erp"

/* ---------- errors ---------- */

export const PlatformAppTypeErrorCode = {
  APP_TYPE_NOT_FOUND: "APP_TYPE_NOT_FOUND",
  APP_TYPE_CODE_TAKEN: "APP_TYPE_CODE_TAKEN",
  APP_TYPE_INACTIVE: "APP_TYPE_INACTIVE",
  /** An application of another type cannot be assigned to this organisation. */
  APPLICATION_TYPE_MISMATCH: "APPLICATION_TYPE_MISMATCH",
  /**
   * Changing an organisation's type while it carries an application assignment is refused
   * until the rule for that case is defined (owner's ruling, 18 Dec 2026). The refusal is
   * deliberate: it names the gap instead of half-applying a change.
   */
  ORGANIZATION_TYPE_CHANGE_UNDEFINED: "ORGANIZATION_TYPE_CHANGE_UNDEFINED",
  /** The organisation whose type is being set does not exist. */
  ORGANIZATION_NOT_FOUND: "ORGANIZATION_NOT_FOUND",
} as const
export type PlatformAppTypeErrorCode =
  (typeof PlatformAppTypeErrorCode)[keyof typeof PlatformAppTypeErrorCode]

/* ---------- atoms ---------- */

const localizedName = (max: number) =>
  z.object({
    en: z.string().trim().min(1).max(max),
    ar: z.string().trim().min(1).max(max),
  })

export const AppTypeNameSchema = localizedName(APP_TYPE_NAME_MAX_LENGTH)
export type AppTypeName = z.infer<typeof AppTypeNameSchema>

/* ---------- inputs ---------- */

export const PlatformAppTypeCreateSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(APP_TYPE_KEY_PATTERN)
    .max(APP_TYPE_KEY_MAX_LENGTH),
  name: AppTypeNameSchema,
  /**
   * Translation map (#2073 dual-write): non-English locales; `en` in a write map
   * means the English base. Optional for older clients; when sent it must agree
   * with `name`, and the legacy `name_ar` column stays written alongside it.
   */
  nameTranslations: TranslationWriteMapSchema.optional(),
})
export type PlatformAppTypeCreate = z.infer<typeof PlatformAppTypeCreateSchema>

export const PlatformAppTypeUpdateSchema = z.object({
  name: AppTypeNameSchema,
  nameTranslations: TranslationWriteMapSchema.optional(),
  isActive: z.boolean(),
})
export type PlatformAppTypeUpdate = z.infer<typeof PlatformAppTypeUpdateSchema>

/**
 * Setting an organisation's type. `null` clears it; the column is nullable because the
 * type is added above an organisation that may not be classified yet.
 */
export const PlatformOrganizationAppTypeSchema = z.object({
  appTypeId: z.string().uuid().nullable(),
})
export type PlatformOrganizationAppType = z.infer<
  typeof PlatformOrganizationAppTypeSchema
>

/* ---------- read DTOs ---------- */

export const PlatformAppTypeSchema = z.object({
  id: z.string().uuid(),
  key: z.string(),
  name: AppTypeNameSchema,
  /** Stored translation map (#2073); the service always emits it. */
  nameTranslations: TranslationWriteMapSchema.optional(),
  isActive: z.boolean(),
  /** Applications inside this type. Zero is a valid state: a market with no product yet. */
  applicationCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type PlatformAppType = z.infer<typeof PlatformAppTypeSchema>

export const PlatformAppTypeListSchema = z.object({
  items: z.array(PlatformAppTypeSchema),
})
export type PlatformAppTypeList = z.infer<typeof PlatformAppTypeListSchema>

export const PlatformAppTypeParamsSchema = z.object({
  appTypeId: z.string().uuid(),
})
export type PlatformAppTypeParams = z.infer<typeof PlatformAppTypeParamsSchema>

/**
 * The organisation's type after a set/clear. `appTypeId: null` is "not
 * classified yet", the same state a fresh organisation starts in.
 */
export const PlatformOrganizationAppTypeResultSchema = z.object({
  organizationId: z.string().uuid(),
  appTypeId: z.string().uuid().nullable(),
})
export type PlatformOrganizationAppTypeResult = z.infer<
  typeof PlatformOrganizationAppTypeResultSchema
>
