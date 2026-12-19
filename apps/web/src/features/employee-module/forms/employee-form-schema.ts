import { z } from "@avuny/zod"
import {
  EMPLOYEE_FIRST_NAME_AR_MAX_LENGTH,
  EMPLOYEE_FIRST_NAME_MAX_LENGTH,
  EMPLOYEE_FIRST_NAME_MIN_LENGTH,
  EMPLOYEE_LAST_NAME_AR_MAX_LENGTH,
  EMPLOYEE_LAST_NAME_MAX_LENGTH,
  EMPLOYEE_LAST_NAME_MIN_LENGTH,
  EMPLOYEE_NATIONAL_ID_MAX_LENGTH,
} from "@avuny/contracts/employee"

import type {
  CreateEmployeeInput,
  EmployeeDto,
  UpdateEmployeeInput,
} from "../types.js"

/**
 * Already-translated validation messages for the employee form, built by the
 * container from the `employee` namespace (`validation.*`) and passed into the
 * schema factory (#1176, #1788). The schema takes only strings: no `t()`, no
 * locale branch, and no code naming any locale. English values are
 * byte-identical to the literal the form showed before the change.
 */
export type EmployeeFormValidation = {
  dateFormat: string
  firstNameRequired: string
  idFormat: string
  lastNameRequired: string
}

// Same bounds and rules as the contract schemas
// (`CreateEmployeeSchema` in `@avuny/contracts/employee` is the source of
// truth); this form schema only adds what a form needs: text inputs are
// always strings, and a blank optional field means "not set" (sent as null,
// or omitted for the status and the id links).
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Blank → null; a non-blank value must be a valid date (`YYYY-MM-DD`). */
const optionalDate = (validation: EmployeeFormValidation) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.string().regex(DATE_PATTERN, validation.dateFormat).nullable())

/** A date the API requires: blank is a validation error, never null. */
const requiredDate = (validation: EmployeeFormValidation) =>
  z.string().trim().regex(DATE_PATTERN, validation.dateFormat)

/** Blank → null; a non-blank value must be a uuid. */
const optionalUuid = (validation: EmployeeFormValidation) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.string().regex(UUID_PATTERN, validation.idFormat).nullable())

export function createEmployeeFormSchema(validation: EmployeeFormValidation) {
  return z.object({
    firstNameEn: z
      .string()
      .trim()
      .min(EMPLOYEE_FIRST_NAME_MIN_LENGTH, validation.firstNameRequired)
      .max(EMPLOYEE_FIRST_NAME_MAX_LENGTH),
    lastNameEn: z
      .string()
      .trim()
      .min(EMPLOYEE_LAST_NAME_MIN_LENGTH, validation.lastNameRequired)
      .max(EMPLOYEE_LAST_NAME_MAX_LENGTH),
    firstNameAr: z
      .string()
      .trim()
      .min(EMPLOYEE_FIRST_NAME_MIN_LENGTH, validation.firstNameRequired)
      .max(EMPLOYEE_FIRST_NAME_AR_MAX_LENGTH),
    lastNameAr: z
      .string()
      .trim()
      .min(EMPLOYEE_LAST_NAME_MIN_LENGTH, validation.lastNameRequired)
      .max(EMPLOYEE_LAST_NAME_AR_MAX_LENGTH),
    nationalId: z
      .string()
      .trim()
      .max(EMPLOYEE_NATIONAL_ID_MAX_LENGTH)
      .transform((value) => (value === "" ? null : value)),
    birthDate: optionalDate(validation),
    hireDate: requiredDate(validation),
    departmentId: optionalUuid(validation),
    positionId: optionalUuid(validation),
    branchId: optionalUuid(validation),
    managerId: optionalUuid(validation),
  })
}

/**
 * Update adds the status field (D-EMP-6): activation/suspension go through
 * `update` with a status limited to ACTIVE / SUSPENDED. TERMINATED is never
 * offered (terminate endpoint only), ON_LEAVE is never set from the UI, and
 * nothing goes back to DRAFT. A blank status means "unchanged".
 */
export function createUpdateEmployeeFormSchema(
  validation: EmployeeFormValidation
) {
  return createEmployeeFormSchema(validation).extend({
    status: z
      .union([z.enum(["ACTIVE", "SUSPENDED"]), z.literal("")])
      .optional()
      .transform((value) =>
        value === "" || value === undefined ? undefined : value
      ),
  })
}

/** What the form holds: text inputs are always strings, "" means "not set". */
export type EmployeeFormInput = z.input<
  ReturnType<typeof createUpdateEmployeeFormSchema>
>

export type EmployeeFormValues = z.output<
  ReturnType<typeof createUpdateEmployeeFormSchema>
>

/** The validated form output is already a create input (status stripped). */
export function toCreateEmployeeInput(
  values: EmployeeFormValues
): CreateEmployeeInput {
  const create = { ...values }
  delete create.status
  return create
}

/** The validated form output is already an update input (full replacement). */
export function toUpdateEmployeeInput(
  values: EmployeeFormValues
): UpdateEmployeeInput {
  return values
}

export function getCreateEmployeeDefaults(): EmployeeFormInput {
  return {
    firstNameEn: "",
    lastNameEn: "",
    firstNameAr: "",
    lastNameAr: "",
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
  employee: EmployeeDto
): EmployeeFormInput {
  return {
    firstNameEn: employee.firstNameEn,
    lastNameEn: employee.lastNameEn,
    firstNameAr: employee.firstNameAr ?? "",
    lastNameAr: employee.lastNameAr ?? "",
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
