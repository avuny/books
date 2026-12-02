import { z } from "@avuny/zod"
import {
  EMPLOYEE_EMAIL_MAX_LENGTH,
  EMPLOYEE_FIRST_NAME_AR_MAX_LENGTH,
  EMPLOYEE_FIRST_NAME_MAX_LENGTH,
  EMPLOYEE_FIRST_NAME_MIN_LENGTH,
  EMPLOYEE_LAST_NAME_AR_MAX_LENGTH,
  EMPLOYEE_LAST_NAME_MAX_LENGTH,
  EMPLOYEE_LAST_NAME_MIN_LENGTH,
  EMPLOYEE_NATIONAL_ID_MAX_LENGTH,
  EMPLOYEE_PHONE_MAX_LENGTH,
  EMPLOYEE_PHONE_MIN_DIGITS,
} from "@avuny/contracts/employee"

import type {
  CreateEmployeeInput,
  EmployeeDto,
  UpdateEmployeeInput,
} from "../types.js"

// Same bounds and rules as the contract schemas
// (`CreateEmployeeSchema` in `@avuny/contracts/employee` is the source of
// truth); this form schema only adds what a form needs: text inputs are
// always strings, and a blank optional field means "not set" (sent as null,
// or omitted for the status and the id links).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^[\d\s+()./-]+$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Blank → null; a non-blank value must be a valid date (`YYYY-MM-DD`). */
const optionalDate = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .pipe(
    z
      .string()
      .regex(DATE_PATTERN, "Invalid date")
      .nullable(),
  )

/** Blank → null; a non-blank value must be a uuid. */
const optionalUuid = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .pipe(z.string().regex(UUID_PATTERN, "Invalid id").nullable())

export const CreateEmployeeFormSchema = z.object({
  firstNameEn: z
    .string()
    .trim()
    .min(EMPLOYEE_FIRST_NAME_MIN_LENGTH)
    .max(EMPLOYEE_FIRST_NAME_MAX_LENGTH),
  lastNameEn: z
    .string()
    .trim()
    .min(EMPLOYEE_LAST_NAME_MIN_LENGTH)
    .max(EMPLOYEE_LAST_NAME_MAX_LENGTH),
  firstNameAr: z
    .string()
    .trim()
    .max(EMPLOYEE_FIRST_NAME_AR_MAX_LENGTH)
    .transform((value) => (value === "" ? null : value)),
  lastNameAr: z
    .string()
    .trim()
    .max(EMPLOYEE_LAST_NAME_AR_MAX_LENGTH)
    .transform((value) => (value === "" ? null : value)),
  email: z
    .string()
    .trim()
    .max(EMPLOYEE_EMAIL_MAX_LENGTH)
    .refine(
      (value) => value === "" || EMAIL_PATTERN.test(value),
      "Invalid email address",
    )
    .transform((value) => (value === "" ? null : value)),
  phone: z
    .string()
    .trim()
    .max(EMPLOYEE_PHONE_MAX_LENGTH)
    .refine(
      (value) =>
        value === "" ||
        (PHONE_PATTERN.test(value) &&
          (value.match(/\d/g) ?? []).length >= EMPLOYEE_PHONE_MIN_DIGITS),
      "Invalid phone number",
    )
    .transform((value) => (value === "" ? null : value)),
  nationalId: z
    .string()
    .trim()
    .max(EMPLOYEE_NATIONAL_ID_MAX_LENGTH)
    .transform((value) => (value === "" ? null : value)),
  birthDate: optionalDate,
  hireDate: optionalDate,
  departmentId: optionalUuid,
  positionId: optionalUuid,
  branchId: optionalUuid,
  managerId: optionalUuid,
})

/**
 * Update adds the status field (D-EMP-6): activation/suspension go through
 * `update` with a status limited to ACTIVE / SUSPENDED. TERMINATED is never
 * offered (terminate endpoint only), ON_LEAVE is never set from the UI, and
 * nothing goes back to DRAFT. A blank status means "unchanged".
 */
export const UpdateEmployeeFormSchema = CreateEmployeeFormSchema.extend({
  status: z
    .union([z.enum(["ACTIVE", "SUSPENDED"]), z.literal("")])
    .optional()
    .transform((value) =>
      value === "" || value === undefined ? undefined : value,
    ),
})

/** What the form holds: text inputs are always strings, "" means "not set". */
export type EmployeeFormInput = z.input<typeof UpdateEmployeeFormSchema>

export type EmployeeFormValues = z.output<typeof UpdateEmployeeFormSchema>

/** The validated form output is already a create input (status stripped). */
export function toCreateEmployeeInput(
  values: EmployeeFormValues,
): CreateEmployeeInput {
  const { status: _status, ...create } = values
  return create
}

/** The validated form output is already an update input (full replacement). */
export function toUpdateEmployeeInput(
  values: EmployeeFormValues,
): UpdateEmployeeInput {
  return values
}

export function getCreateEmployeeDefaults(): EmployeeFormInput {
  return {
    firstNameEn: "",
    lastNameEn: "",
    firstNameAr: "",
    lastNameAr: "",
    email: "",
    phone: "",
    nationalId: "",
    birthDate: "",
    hireDate: "",
    departmentId: "",
    positionId: "",
    branchId: "",
    managerId: "",
  }
}

export function getUpdateEmployeeDefaults(
  employee: EmployeeDto,
): EmployeeFormInput {
  return {
    firstNameEn: employee.firstNameEn,
    lastNameEn: employee.lastNameEn,
    firstNameAr: employee.firstNameAr ?? "",
    lastNameAr: employee.lastNameAr ?? "",
    email: employee.email ?? "",
    phone: employee.phone ?? "",
    nationalId: employee.nationalId ?? "",
    birthDate: employee.birthDate ?? "",
    hireDate: employee.hireDate ?? "",
    departmentId: employee.departmentId ?? "",
    positionId: employee.positionId ?? "",
    branchId: employee.branchId ?? "",
    managerId: employee.managerId ?? "",
    status:
      employee.status === "ACTIVE" || employee.status === "SUSPENDED"
        ? employee.status
        : "",
  }
}
