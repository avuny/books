import { z } from "@avuny/zod"
import {
  EMPLOYEE_CODE_MAX_LENGTH,
  EMPLOYEE_CODE_MIN_LENGTH,
  EMPLOYEE_DEFAULT_PAGE,
  EMPLOYEE_DEFAULT_PAGE_SIZE,
  EMPLOYEE_MAX_PAGE_SIZE,
  EMPLOYEE_NAME_MAX_LENGTH,
  EMPLOYEE_NAME_MIN_LENGTH,
  EMPLOYEE_NATIONAL_ID_MAX_LENGTH,
  EMPLOYEE_NATIONAL_ID_MIN_LENGTH,
  EMPLOYEE_OPTION_DEFAULT_LIMIT,
  EMPLOYEE_OPTION_MAX_LIMIT,
  EMPLOYEE_SEARCH_MAX_LENGTH,
  EMPLOYEE_STATUSES,
  EMPLOYEE_TERMINATE_REASON_MAX_LENGTH,
  EMPLOYEE_UPDATABLE_STATUSES,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const EmployeeStatusSchema = z.enum(EMPLOYEE_STATUSES)

/**
 * Statuses the update endpoint accepts (D-EMP-6, as amended 2026-12-02:
 * the schema accepts the FULL status enum and the service rejects
 * disallowed targets with HR_EMPLOYEE_INVALID_TRANSITION, 409. The
 * rejection moved from schema validation (422) to the service (409) so
 * the service-level transition table is the single authority; the
 * intent is unchanged — `update` can only move between ACTIVE and
 * SUSPENDED. TERMINATED is set only by the terminate endpoint, ON_LEAVE
 * only by the leave module (D-EMP-7), and DRAFT is never re-entered.
 * Kept for reference: the ACTIVE/SUSPENDED subset below is no longer
 * the schema's status type.
 */
export const EmployeeUpdatableStatusSchema = z.enum(
  EMPLOYEE_UPDATABLE_STATUSES,
)

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/**
 * Business-day date (YYYY-MM-DD, SPEC §3; H3: dates use the organization
 * time zone). One shape for every employee date field — never defined twice.
 */
export const EmployeeDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

const EmployeeNameSchema = z
  .string()
  .trim()
  .min(EMPLOYEE_NAME_MIN_LENGTH)
  .max(EMPLOYEE_NAME_MAX_LENGTH)

const EmployeeNationalIdSchema = z
  .string()
  .trim()
  .min(EMPLOYEE_NATIONAL_ID_MIN_LENGTH)
  .max(EMPLOYEE_NATIONAL_ID_MAX_LENGTH)

/* ---------- create employee ---------- */

/**
 * CreateEmployeeSchema — POST body (SPEC §3, §4 R1).
 * The employee code is generated per organization by the service (R1:
 * never reused or edited) and is never client input. Initial status is
 * always DRAFT (set by the service, never by the client). A termination
 * date cannot be set at creation: it is set only by the terminate
 * endpoint (R2).
 * `departmentId` / `positionId` / `branchId` are soft references (plain
 * uuid, no FK — D-EMP-1): the org-structure tables do not exist yet (#465)
 * and the service does not validate them. `partyId` is the optional vendor
 * link (D-HR-2): the service validates it is an active vendor party.
 */
export const CreateEmployeeSchema = z
  .object({
    firstNameEn: EmployeeNameSchema,
    lastNameEn: EmployeeNameSchema,
    firstNameAr: EmployeeNameSchema,
    lastNameAr: EmployeeNameSchema,
    nationalId: EmployeeNationalIdSchema.nullish(),
    birthDate: EmployeeDateSchema.nullish(),
    hireDate: EmployeeDateSchema,
    terminationDate: EmployeeDateSchema.nullish(),
    departmentId: z.string().uuid().nullish(),
    positionId: z.string().uuid().nullish(),
    managerId: z.string().uuid().nullish(),
    branchId: z.string().uuid().nullish(),
    userId: z.string().uuid().nullish(),
    partyId: z.string().uuid().nullish(),
  })
  .refine((v) => v.terminationDate == null, {
    message: "Termination date cannot be set at creation",
  })
export type CreateEmployeeInput = z.infer<typeof CreateEmployeeSchema>

/* ---------- update employee ---------- */

/**
 * UpdateEmployeeSchema — PATCH body (SPEC §4 R5, R6; D-EMP-6 as amended
 * 2026-12-02). The schema accepts any valid status value; whether a
 * status value is a legal transition from the current status is a
 * service rule (HR_EMPLOYEE_INVALID_TRANSITION, 409). Only ACTIVE /
 * SUSPENDED moves succeed: TERMINATED is set only by the terminate
 * endpoint, ON_LEAVE only by the leave module (D-EMP-7), and DRAFT is
 * never re-entered. The schema is not `.strict()` — an out-of-range
 * status key is rejected by the enum above.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateEmployeeSchema = z
  .object({
    firstNameEn: EmployeeNameSchema.optional(),
    lastNameEn: EmployeeNameSchema.optional(),
    firstNameAr: EmployeeNameSchema.optional(),
    lastNameAr: EmployeeNameSchema.optional(),
    nationalId: EmployeeNationalIdSchema.nullable().optional(),
    birthDate: EmployeeDateSchema.nullable().optional(),
    hireDate: EmployeeDateSchema.optional(),
    terminationDate: EmployeeDateSchema.nullable().optional(),
    departmentId: z.string().uuid().nullable().optional(),
    positionId: z.string().uuid().nullable().optional(),
    managerId: z.string().uuid().nullable().optional(),
    branchId: z.string().uuid().nullable().optional(),
    userId: z.string().uuid().nullable().optional(),
    partyId: z.string().uuid().nullable().optional(),
    status: EmployeeStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateEmployeeInput = z.infer<typeof UpdateEmployeeSchema>

/* ---------- lifecycle inputs ---------- */

/**
 * TerminateEmployeeSchema — POST .../terminate body (SPEC §4 R2, D-EMP-4).
 * Termination sets status TERMINATED and a termination date; a reason is
 * required (HR_EMPLOYEE_TERMINATE_REASON_REQUIRED, 422, when missing).
 */
export const TerminateEmployeeSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, { message: "A reason is required to terminate an employee" })
    .max(EMPLOYEE_TERMINATE_REASON_MAX_LENGTH),
})
export type TerminateEmployeeInput = z.infer<typeof TerminateEmployeeSchema>

/* ---------- params ---------- */

export const EmployeeParamSchema = z.object({
  employeeId: z.string().uuid(),
})
export type EmployeeParam = z.infer<typeof EmployeeParamSchema>

/* ---------- list queries ---------- */

export const EmployeeOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(EMPLOYEE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(EMPLOYEE_MAX_PAGE_SIZE)
    .default(EMPLOYEE_DEFAULT_PAGE_SIZE),
  status: EmployeeStatusSchema.optional(),
  departmentId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  // No `.transform()` here: a transform after `.optional()` makes the
  // key REQUIRED in the inferred output type (`search: string |
  // undefined`), which breaks direct service callers that omit it.
  // Empty strings are normalized downstream instead: the service
  // passes `query.search || undefined` and the repository treats a
  // falsy search as no filter.
  search: z.string().trim().max(EMPLOYEE_SEARCH_MAX_LENGTH).optional(),
})
export type EmployeeOffsetListQuery = z.infer<
  typeof EmployeeOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors (lead pattern). */
export const EmployeeOptionsSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(EMPLOYEE_OPTION_MAX_LIMIT)
    .default(EMPLOYEE_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  // No `.transform()` here either (see the list query above): the
  // repository treats a falsy search as no filter.
  search: z.string().trim().max(EMPLOYEE_SEARCH_MAX_LENGTH).optional(),
})
export type EmployeeOptionsQuery = z.infer<typeof EmployeeOptionsSchema>

export const EmployeeOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type EmployeeOptionCursor = z.infer<typeof EmployeeOptionCursorSchema>

/* ---------- DTOs ---------- */

export const EmployeeDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z.string().min(EMPLOYEE_CODE_MIN_LENGTH).max(EMPLOYEE_CODE_MAX_LENGTH),
  status: EmployeeStatusSchema,
  firstNameEn: z.string(),
  lastNameEn: z.string(),
  firstNameAr: z.string(),
  lastNameAr: z.string(),
  // Sensitive (H7 / SPEC §4 R3): masked unless the caller holds
  // `read_sensitive:employee`; never in lists, logs or audit metadata.
  nationalId: z.string().nullable(),
  birthDate: EmployeeDateSchema.nullable(),
  hireDate: EmployeeDateSchema,
  terminationDate: EmployeeDateSchema.nullable(),
  departmentId: z.string().uuid().nullable(),
  positionId: z.string().uuid().nullable(),
  managerId: z.string().uuid().nullable(),
  branchId: z.string().uuid().nullable(),
  userId: z.string().uuid().nullable(),
  partyId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type EmployeeDto = z.infer<typeof EmployeeDtoSchema>

/**
 * List rows never carry sensitive fields (H7): national id and birth date
 * are omitted entirely, not merely masked.
 */
export const EmployeeListItemDtoSchema = EmployeeDtoSchema.omit({
  nationalId: true,
  birthDate: true,
})
export type EmployeeListItemDto = z.infer<typeof EmployeeListItemDtoSchema>

export const EmployeeOffsetListResponseSchema = z.object({
  items: z.array(EmployeeListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type EmployeeOffsetListResponse = z.infer<
  typeof EmployeeOffsetListResponseSchema
>

export const EmployeeOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type EmployeeOptionDto = z.infer<typeof EmployeeOptionDtoSchema>

/* ---------- delete employee ---------- */

/** Soft-delete response: the id of the soft-deleted employee. */
export const DeleteEmployeeResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteEmployeeResponse = z.infer<
  typeof DeleteEmployeeResponseSchema
>

/* ---------- terminate employee ---------- */

/** Terminate response: the employee in its new TERMINATED state. */
export const TerminateEmployeeResponseSchema = z.object({
  employee: EmployeeDtoSchema,
})
export type TerminateEmployeeResponse = z.infer<
  typeof TerminateEmployeeResponseSchema
>
