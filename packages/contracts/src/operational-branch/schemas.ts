import { z } from "@avuny/zod"
import {
  OPERATIONAL_BRANCH_ADDRESS_LINE_MAX_LENGTH,
  OPERATIONAL_BRANCH_CITY_MAX_LENGTH,
  OPERATIONAL_BRANCH_CODE_MAX_LENGTH,
  OPERATIONAL_BRANCH_CODE_MIN_LENGTH,
  OPERATIONAL_BRANCH_CODE_REGEX,
  OPERATIONAL_BRANCH_CONTACT_EMAIL_MAX_LENGTH,
  OPERATIONAL_BRANCH_CONTACT_NAME_MAX_LENGTH,
  OPERATIONAL_BRANCH_CONTACT_PHONE_MAX_LENGTH,
  OPERATIONAL_BRANCH_COUNTRY_CODE_LENGTH,
  OPERATIONAL_BRANCH_LIST_DEFAULT_PAGE_SIZE,
  OPERATIONAL_BRANCH_LIST_MAX_PAGE_SIZE,
  OPERATIONAL_BRANCH_NAME_MAX_LENGTH,
  OPERATIONAL_BRANCH_NAME_MIN_LENGTH,
  OPERATIONAL_BRANCH_OPTIONS_DEFAULT_LIMIT,
  OPERATIONAL_BRANCH_OPTIONS_MAX_LIMIT,
  OPERATIONAL_BRANCH_POSTAL_CODE_MAX_LENGTH,
  OPERATIONAL_BRANCH_REGION_MAX_LENGTH,
  OPERATIONAL_BRANCH_BLOCKER_KINDS,
  OPERATIONAL_BRANCH_STATUSES,
  OPERATIONAL_BRANCH_TYPES,
} from "./constants.js"

/* ---------- fields ---------- */

const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(OPERATIONAL_BRANCH_CODE_MIN_LENGTH)
  .max(OPERATIONAL_BRANCH_CODE_MAX_LENGTH)
  .regex(OPERATIONAL_BRANCH_CODE_REGEX)
const nameSchema = z
  .string()
  .trim()
  .min(OPERATIONAL_BRANCH_NAME_MIN_LENGTH)
  .max(OPERATIONAL_BRANCH_NAME_MAX_LENGTH)
const addressLineSchema = z.string().trim().min(1).max(OPERATIONAL_BRANCH_ADDRESS_LINE_MAX_LENGTH)
const citySchema = z.string().trim().min(1).max(OPERATIONAL_BRANCH_CITY_MAX_LENGTH)
const regionSchema = z.string().trim().min(1).max(OPERATIONAL_BRANCH_REGION_MAX_LENGTH)
const postalCodeSchema = z.string().trim().min(1).max(OPERATIONAL_BRANCH_POSTAL_CODE_MAX_LENGTH)
const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(OPERATIONAL_BRANCH_COUNTRY_CODE_LENGTH)
  .regex(/^[A-Z]{2}$/)
const contactNameSchema = z.string().trim().min(1).max(OPERATIONAL_BRANCH_CONTACT_NAME_MAX_LENGTH)
const contactPhoneSchema = z.string().trim().min(1).max(OPERATIONAL_BRANCH_CONTACT_PHONE_MAX_LENGTH)
const contactEmailSchema = z
  .string()
  .trim()
  .min(3)
  .max(OPERATIONAL_BRANCH_CONTACT_EMAIL_MAX_LENGTH)
  .email()

/* ---------- create / update ---------- */

export const CreateOperationalBranchSchema = z.object({
  code: codeSchema,
  nameEn: nameSchema,
  nameAr: nameSchema,
  /** Descriptive only (OD-9): the type never changes authorization or accounting behaviour. */
  type: z.enum(OPERATIONAL_BRANCH_TYPES).default("store"),
  addressLine: addressLineSchema.nullish(),
  city: citySchema.nullish(),
  region: regionSchema.nullish(),
  postalCode: postalCodeSchema.nullish(),
  countryCode: countryCodeSchema.nullish(),
  contactName: contactNameSchema.nullish(),
  contactPhone: contactPhoneSchema.nullish(),
  contactEmail: contactEmailSchema.nullish(),
  /** The first branch of an organization is its default; later ones move the flag through set-default. */
  isDefault: z.boolean().default(false),
})
export type CreateOperationalBranchInput = z.infer<typeof CreateOperationalBranchSchema>

/**
 * `null` clears an optional field. `code` is accepted only while the branch has never been used in a
 * posted document (B1 has no such document, so the rule is a documented stub: the service refuses a
 * code change with `OPERATIONAL_BRANCH_CODE_LOCKED` once the port says the branch is referenced).
 * `isDefault` is not here on purpose: moving the default is its own route so exactly one branch can
 * hold it at a time.
 */
export const UpdateOperationalBranchSchema = z.object({
  code: codeSchema.optional(),
  nameEn: nameSchema.optional(),
  nameAr: nameSchema.optional(),
  type: z.enum(OPERATIONAL_BRANCH_TYPES).optional(),
  addressLine: addressLineSchema.nullable().optional(),
  city: citySchema.nullable().optional(),
  region: regionSchema.nullable().optional(),
  postalCode: postalCodeSchema.nullable().optional(),
  countryCode: countryCodeSchema.nullable().optional(),
  contactName: contactNameSchema.nullable().optional(),
  contactPhone: contactPhoneSchema.nullable().optional(),
  contactEmail: contactEmailSchema.nullable().optional(),
}).strict()
/*
 * The schema is `.strict()` — an `isDefault` key would otherwise be stripped by Zod — so a caller
 * that asks to move the default gets a validation error naming the key instead of a silent no-op,
 * and has to use the set-default route, which keeps exactly one default per organization. (`z.never()`
 * would say the same thing to a reader but the OpenAPI generator cannot render it, and the routes
 * this schema backs are generated.)
 */
export type UpdateOperationalBranchInput = z.infer<typeof UpdateOperationalBranchSchema>

export const OperationalBranchListQuerySchema = z.object({
  status: z.enum(OPERATIONAL_BRANCH_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(OPERATIONAL_BRANCH_LIST_MAX_PAGE_SIZE)
    .default(OPERATIONAL_BRANCH_LIST_DEFAULT_PAGE_SIZE),
})
export type OperationalBranchListQuery = z.infer<typeof OperationalBranchListQuerySchema>

/**
 * The picker query. Active branches only, default first then name. There is no scope filter in B1;
 * B3 adds member scope here, which is why the route says so in its own comment.
 */
export const OperationalBranchOptionsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(OPERATIONAL_BRANCH_OPTIONS_MAX_LIMIT)
    .default(OPERATIONAL_BRANCH_OPTIONS_DEFAULT_LIMIT),
})
export type OperationalBranchOptionsQuery = z.infer<typeof OperationalBranchOptionsQuerySchema>

/* ---------- DTOs ---------- */
export const OperationalBranchDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  type: z.enum(OPERATIONAL_BRANCH_TYPES),
  status: z.enum(OPERATIONAL_BRANCH_STATUSES),
  isDefault: z.boolean(),
  addressLine: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  postalCode: z.string().nullable(),
  countryCode: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type OperationalBranchDto = z.infer<typeof OperationalBranchDtoSchema>

/** The data-table row carries the whole DTO in B1: a branch has few fields and the table shows them. */
export const OperationalBranchListItemDtoSchema = OperationalBranchDtoSchema
export type OperationalBranchListItemDto = OperationalBranchDto

export const OperationalBranchListResponseSchema = z.object({
  items: z.array(OperationalBranchListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type OperationalBranchListResponse = z.infer<typeof OperationalBranchListResponseSchema>

/** The picker item: what a select needs and nothing else. */
export const OperationalBranchOptionDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
})
export type OperationalBranchOptionDto = z.infer<typeof OperationalBranchOptionDtoSchema>

/**
 * One registered deactivation check's verdict. `kind` names the check so the caller can explain
 * which dependency blocks the branch; B1 registers only `default_branch`.
 */
export const OperationalBranchBlockerDtoSchema = z.object({
  kind: z.enum(OPERATIONAL_BRANCH_BLOCKER_KINDS),
  message: z.string(),
  count: z.number().int().nullable(),
})
export type OperationalBranchBlockerDto = z.infer<typeof OperationalBranchBlockerDtoSchema>

/**
 * The deactivation read. `registeredKinds` is the point: it lists which checks actually ran, so an
 * empty `blockers` array is not mistaken for "this branch has no dependencies".
 */
export const OperationalBranchBlockersDtoSchema = z.object({
  branchId: z.string().uuid(),
  canDeactivate: z.boolean(),
  registeredKinds: z.array(z.enum(OPERATIONAL_BRANCH_BLOCKER_KINDS)),
  blockers: z.array(OperationalBranchBlockerDtoSchema),
})
export type OperationalBranchBlockersDto = z.infer<typeof OperationalBranchBlockersDtoSchema>

export const DeleteOperationalBranchResultSchema = z.object({ id: z.string().uuid() })
export type DeleteOperationalBranchResult = z.infer<typeof DeleteOperationalBranchResultSchema>
