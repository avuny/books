import { z } from "@avuny/zod"
import {
  LEAVE_REASON_MAX_LENGTH,
  LEAVE_REASON_MIN_LENGTH,
} from "@avuny/contracts/leave"

import type { LeaveFormValidationStrings } from "./leave-form-validation.js"
import type {
  CreateLeaveRequestInput,
  LeaveRequestDto,
  UpdateLeaveRequestInput,
} from "../types.js"

// Bounds come from `@avuny/contracts/leave` (contracts is the source of
// truth): reason is required, 1–500 chars; employeeId is required
// (the API sets `requestedBy` from the caller, never from the client,
// but the request itself is always for a concrete employee).
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Half-day select values. The form offers "full" / "half" per boundary
 * day; the container maps them to the `startHalfDay` / `endHalfDay`
 * booleans the API takes (contracts: half-day flags apply only to a
 * single-day request, and one day cannot be two half days).
 */
export const HALF_DAY_OPTIONS = ["full", "half"] as const
export type HalfDayOption = (typeof HALF_DAY_OPTIONS)[number]

const halfDayOption = z.enum(HALF_DAY_OPTIONS)

/**
 * Create and update share one schema shape; the form builds it from
 * `copy.validation` (already-translated strings, see
 * `leave-form-validation.ts`). Every cross-field refine carries a
 * field `path`, so its error renders on that field.
 */
export function createLeaveRequestFormSchema(
  validation: LeaveFormValidationStrings
) {
  /** A date the API requires: blank is a validation error, never null. */
  const requiredDate = z
    .string()
    .trim()
    .regex(DATE_PATTERN, validation.invalidDate)

  /** A uuid the API requires: blank is a validation error, never null. */
  const requiredUuid = z
    .string()
    .trim()
    .regex(UUID_PATTERN, validation.invalidId)

  return z
    .object({
      leaveTypeId: requiredUuid,
      employeeId: requiredUuid,
      startDate: requiredDate,
      endDate: requiredDate,
      startHalfDay: halfDayOption,
      endHalfDay: halfDayOption,
      reason: z
        .string()
        .trim()
        .min(LEAVE_REASON_MIN_LENGTH, validation.reasonRequired)
        .max(LEAVE_REASON_MAX_LENGTH, validation.reasonTooLong),
    })
    .refine((v) => v.endDate >= v.startDate, {
      message: validation.endDateBeforeStartDate,
      path: ["endDate"],
    })
    .refine(
      (v) =>
        v.startDate === v.endDate ||
        (v.startHalfDay === "full" && v.endHalfDay === "full"),
      {
        message: validation.halfDaySingleDayOnly,
        path: ["startHalfDay"],
      }
    )
    .refine(
      (v) =>
        v.startDate !== v.endDate ||
        !(v.startHalfDay === "half" && v.endHalfDay === "half"),
      {
        message: validation.singleDayTwoHalfDays,
        path: ["endHalfDay"],
      }
    )
}

/** What the form holds: text inputs are always strings, "" means "not set". */
export type LeaveRequestFormInput = z.input<
  ReturnType<typeof createLeaveRequestFormSchema>
>

export type LeaveRequestFormValues = z.output<
  ReturnType<typeof createLeaveRequestFormSchema>
>

export function toCreateLeaveRequestInput(
  values: LeaveRequestFormValues
): CreateLeaveRequestInput {
  return {
    employeeId: values.employeeId,
    leaveTypeId: values.leaveTypeId,
    startDate: values.startDate,
    endDate: values.endDate,
    startHalfDay: values.startHalfDay === "half",
    endHalfDay: values.endHalfDay === "half",
    reason: values.reason,
  }
}

export function toUpdateLeaveRequestInput(
  values: LeaveRequestFormValues
): UpdateLeaveRequestInput {
  return {
    leaveTypeId: values.leaveTypeId,
    startDate: values.startDate,
    endDate: values.endDate,
    startHalfDay: values.startHalfDay === "half",
    endHalfDay: values.endHalfDay === "half",
    reason: values.reason,
  }
}

export function getCreateLeaveRequestDefaults(): LeaveRequestFormInput {
  return {
    leaveTypeId: "",
    employeeId: "",
    startDate: "",
    endDate: "",
    startHalfDay: "full",
    endHalfDay: "full",
    reason: "",
  }
}

export function getUpdateLeaveRequestDefaults(
  request: LeaveRequestDto
): LeaveRequestFormInput {
  return {
    leaveTypeId: request.leaveTypeId,
    employeeId: request.employeeId,
    startDate: request.startDate,
    endDate: request.endDate,
    startHalfDay: request.startHalfDay ? "half" : "full",
    endHalfDay: request.endHalfDay ? "half" : "full",
    reason: request.reason ?? "",
  }
}
