import { z } from "@avuny/zod"
import {
  ENROLLMENT_NOTES_MAX_LENGTH,
  ENROLLMENT_RESULTS,
  ENROLLMENT_STATUSES,
} from "@avuny/contracts/training"

import type { CreateEnrollmentInput, UpdateEnrollmentInput } from "../types.js"

/**
 * Already-translated validation messages for the enrollment form, built by the
 * container from the `training` namespace (`validation.*`) and passed into the
 * schema factory (#1176). Both forms take it: the create form's two combobox
 * ids are required, and the update form's result depends on the status.
 */
export type EnrollmentFormValidation = {
  employeeRequired: string
  resultOnlyWhenAttended: string
  sessionRequired: string
}

export function createEnrollmentFormSchema(
  validation: EnrollmentFormValidation
) {
  return z.object({
    sessionId: z.string().uuid(validation.sessionRequired),
    employeeId: z.string().uuid(validation.employeeRequired),
    notes: z
      .string()
      .trim()
      .max(ENROLLMENT_NOTES_MAX_LENGTH)
      .nullable()
      .optional(),
  })
}

export type EnrollmentFormInput = z.input<
  ReturnType<typeof createEnrollmentFormSchema>
>
export type EnrollmentFormValues = z.output<
  ReturnType<typeof createEnrollmentFormSchema>
>

export function createUpdateEnrollmentFormSchema(
  validation: EnrollmentFormValidation
) {
  return z
    .object({
      status: z.enum(ENROLLMENT_STATUSES).optional(),
      result: z.enum(ENROLLMENT_RESULTS).nullable().optional(),
      notes: z
        .string()
        .trim()
        .max(ENROLLMENT_NOTES_MAX_LENGTH)
        .nullable()
        .optional(),
    })
    .refine(
      (v) =>
        v.result === undefined ||
        v.result === null ||
        v.status === undefined ||
        v.status === "ATTENDED",
      { message: validation.resultOnlyWhenAttended }
    )
}

export type UpdateEnrollmentFormInput = z.input<
  ReturnType<typeof createUpdateEnrollmentFormSchema>
>
export type UpdateEnrollmentFormValues = z.output<
  ReturnType<typeof createUpdateEnrollmentFormSchema>
>

export function getCreateEnrollmentDefaults(
  initialSessionId?: string
): EnrollmentFormInput {
  return {
    sessionId: initialSessionId ?? "",
    employeeId: "",
    notes: null,
  }
}

export function getUpdateEnrollmentDefaults(input: {
  result: "PASSED" | "FAILED" | null
  notes: string | null
}): UpdateEnrollmentFormInput {
  return {
    status: undefined,
    result: input.result ?? undefined,
    notes: input.notes,
  }
}

const emptyToNull = (v: string | null | undefined): string | null =>
  v && v.trim() !== "" ? v : null

export function toCreateEnrollmentInput(
  values: EnrollmentFormValues
): CreateEnrollmentInput {
  return {
    sessionId: values.sessionId,
    employeeId: values.employeeId,
    notes: emptyToNull(values.notes),
  }
}

export function toUpdateEnrollmentInput(
  values: UpdateEnrollmentFormValues
): UpdateEnrollmentInput {
  return {
    status: values.status,
    // A result only rides along with ATTENDED (or an unchanged
    // status, where the server checks the stored status).
    result:
      values.status === undefined || values.status === "ATTENDED"
        ? (values.result ?? null)
        : null,
    notes: emptyToNull(values.notes),
  }
}
