import { z } from "@avuny/zod"
import {
  LEAVE_TYPE_CODE_MAX_LENGTH,
  LEAVE_TYPE_CODE_MIN_LENGTH,
  LEAVE_NAME_MAX_LENGTH,
} from "@avuny/contracts/leave"

import type { LeaveFormValidationStrings } from "./leave-form-validation.js"
import type {
  CreateLeaveTypeInput,
  LeaveTypeDto,
  UpdateLeaveTypeInput,
} from "../types.js"

// Bounds come from `@avuny/contracts/leave` (contracts is the source of
// truth). Re-exported so existing import sites keep working.
export { LEAVE_TYPE_CODE_MAX_LENGTH, LEAVE_NAME_MAX_LENGTH }

/**
 * Create and update share one schema shape; the form builds it from
 * `copy.validation` (already-translated strings, see
 * `leave-form-validation.ts`).
 */
export function createLeaveTypeFormSchema(
  validation: LeaveFormValidationStrings
) {
  /** Blank → null; a non-blank value must be a non-negative integer. */
  const optionalMaxDays = z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(
      z
        .string()
        .regex(/^\d+$/, validation.maxConsecutiveDaysWholeNumber)
        .transform((value) => Number(value))
        .nullable()
    )

  const name = z
    .string()
    .trim()
    .min(1, validation.nameRequired)
    .max(LEAVE_NAME_MAX_LENGTH, validation.nameTooLong)

  return z.object({
    code: z
      .string()
      .trim()
      .min(LEAVE_TYPE_CODE_MIN_LENGTH, validation.codeRequired)
      .max(LEAVE_TYPE_CODE_MAX_LENGTH, validation.codeTooLong)
      .regex(/^[A-Z0-9_]+$/, validation.codeFormat),
    nameEn: name,
    nameAr: name,
    paid: z.enum(["paid", "unpaid"]),
    requiresAttachment: z.enum(["required", "not-required"]),
    // Required by CreateLeaveTypeInput (contracts): the select defaults
    // to "NONE" (no carry-over), matching the contract default.
    carryOverMode: z.enum(["NONE", "CARRY_ALL", "CARRY_UP_TO_DAYS"]),
    maxConsecutiveDays: optionalMaxDays,
  })
}

/** What the form holds: text inputs are always strings, "" means "not set". */
export type LeaveTypeFormInput = z.input<
  ReturnType<typeof createLeaveTypeFormSchema>
>

export type LeaveTypeFormValues = z.output<
  ReturnType<typeof createLeaveTypeFormSchema>
>

export function toCreateLeaveTypeInput(
  values: LeaveTypeFormValues
): CreateLeaveTypeInput {
  return {
    code: values.code,
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    paid: values.paid === "paid",
    requiresAttachment: values.requiresAttachment === "required",
    carryOverMode: values.carryOverMode,
    maxConsecutiveDays: values.maxConsecutiveDays ?? undefined,
  }
}

export function toUpdateLeaveTypeInput(
  values: LeaveTypeFormValues
): UpdateLeaveTypeInput {
  return {
    code: values.code,
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    paid: values.paid === "paid",
    requiresAttachment: values.requiresAttachment === "required",
    carryOverMode: values.carryOverMode,
    maxConsecutiveDays: values.maxConsecutiveDays ?? undefined,
  }
}

export function getCreateLeaveTypeDefaults(): LeaveTypeFormInput {
  return {
    code: "",
    nameEn: "",
    nameAr: "",
    paid: "paid",
    requiresAttachment: "not-required",
    carryOverMode: "NONE",
    maxConsecutiveDays: "",
  }
}

export function getUpdateLeaveTypeDefaults(
  leaveType: LeaveTypeDto
): LeaveTypeFormInput {
  return {
    code: leaveType.code,
    nameEn: leaveType.nameEn,
    nameAr: leaveType.nameAr,
    paid: leaveType.paid ? "paid" : "unpaid",
    requiresAttachment: leaveType.requiresAttachment
      ? "required"
      : "not-required",
    carryOverMode: leaveType.carryOverMode,
    maxConsecutiveDays:
      leaveType.maxConsecutiveDays === null
        ? ""
        : String(leaveType.maxConsecutiveDays),
  }
}
