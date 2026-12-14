import { z } from "@avuny/zod"
import { LEAVE_REASON_MAX_LENGTH, LEAVE_REASON_MIN_LENGTH } from "@avuny/contracts/leave"

import type { MeCreateLeaveRequestInput } from "../types.js"

// Bounds come from `@avuny/contracts/leave` (contracts is the source of
// truth): reason is required, 1–500 chars. Unlike the leave module's own
// form, this form has NO employeeId field: the /me endpoint derives the
// employee from the authenticated member link (R1), so the client must
// never send one.
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A date the API requires: blank is a validation error, never null. */
const requiredDate = z.string().trim().regex(DATE_PATTERN, "Invalid date")

/** A uuid the API requires: blank is a validation error, never null. */
const requiredUuid = z.string().trim().regex(UUID_PATTERN, "Invalid id")

const requiredReason = z
  .string()
  .trim()
  .min(LEAVE_REASON_MIN_LENGTH)
  .max(LEAVE_REASON_MAX_LENGTH)

/**
 * Half-day select values. The form offers "full" / "half" per boundary
 * day; the container maps them to the `startHalfDay` / `endHalfDay`
 * booleans the API takes (contracts: half-day flags apply only to a
 * single-day request, and one day cannot be two half days).
 */
export const HALF_DAY_OPTIONS = ["full", "half"] as const
export type HalfDayOption = (typeof HALF_DAY_OPTIONS)[number]

const halfDayOption = z.enum(HALF_DAY_OPTIONS)

export const CreateSelfServiceLeaveRequestFormSchema = z
  .object({
    leaveTypeId: requiredUuid,
    startDate: requiredDate,
    endDate: requiredDate,
    startHalfDay: halfDayOption,
    endHalfDay: halfDayOption,
    reason: requiredReason,
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  })
  .refine(
    (v) =>
      v.startDate === v.endDate ||
      (v.startHalfDay === "full" && v.endHalfDay === "full"),
    {
      message: "Half-day flags apply only to a single-day request",
      path: ["startHalfDay"],
    },
  )
  .refine(
    (v) =>
      v.startDate !== v.endDate ||
      !(v.startHalfDay === "half" && v.endHalfDay === "half"),
    {
      message: "A single day cannot be two half days",
      path: ["endHalfDay"],
    },
  )

/** What the form holds: text inputs are always strings, "" means "not set". */
export type SelfServiceLeaveRequestFormInput = z.input<
  typeof CreateSelfServiceLeaveRequestFormSchema
>

export type SelfServiceLeaveRequestFormValues = z.output<
  typeof CreateSelfServiceLeaveRequestFormSchema
>

export function toCreateSelfServiceLeaveRequestInput(
  values: SelfServiceLeaveRequestFormValues,
): MeCreateLeaveRequestInput {
  return {
    leaveTypeId: values.leaveTypeId,
    startDate: values.startDate,
    endDate: values.endDate,
    startHalfDay: values.startHalfDay === "half",
    endHalfDay: values.endHalfDay === "half",
    reason: values.reason,
  }
}

export function getCreateSelfServiceLeaveRequestDefaults(): SelfServiceLeaveRequestFormInput {
  return {
    leaveTypeId: "",
    startDate: "",
    endDate: "",
    startHalfDay: "full",
    endHalfDay: "full",
    reason: "",
  }
}
