import { z } from "@avuny/zod"
import {
  LEAVE_ADJUSTMENT_REASON_MAX_LENGTH,
  LEAVE_ADJUSTMENT_REASON_MIN_LENGTH,
} from "@avuny/contracts/leave"

import { parseHalfUnits } from "../lib/leave-days.js"
import type { LeaveFormValidationStrings } from "./leave-form-validation.js"
import type { AdjustLeaveLedgerInput } from "../types.js"

// Adjustment input is whole or half days as text ("2", "2.5", "-1.5").
// The container converts it to integer half-day units; the API never
// receives a float (see `lib/leave-days.ts`). The adjustment is always
// an ADJUSTMENT row (the form never posts ACCRUAL / CARRY_OVER rows)
// and always carries an effective date (the API requires one).
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * The form builds its schema from `copy.validation`
 * (already-translated strings, see `leave-form-validation.ts`).
 */
export function createAdjustLeaveBalanceFormSchema(
  validation: LeaveFormValidationStrings
) {
  return z.object({
    halfUnitsText: z
      .string()
      .trim()
      .refine((value) => parseHalfUnits(value) !== null, {
        message: validation.adjustmentDaysInvalid,
      })
      .refine((value) => parseHalfUnits(value) !== 0, {
        message: validation.adjustmentZero,
      }),
    reason: z
      .string()
      .trim()
      .min(LEAVE_ADJUSTMENT_REASON_MIN_LENGTH, validation.reasonRequired)
      .max(LEAVE_ADJUSTMENT_REASON_MAX_LENGTH, validation.reasonTooLong),
    effectiveDate: z
      .string()
      .trim()
      .regex(DATE_PATTERN, validation.invalidDate),
  })
}

export type AdjustLeaveBalanceFormInput = z.input<
  ReturnType<typeof createAdjustLeaveBalanceFormSchema>
>

export type AdjustLeaveBalanceFormValues = z.output<
  ReturnType<typeof createAdjustLeaveBalanceFormSchema>
>

export function toAdjustLeaveLedgerInput(
  employeeId: string,
  leaveTypeId: string,
  values: AdjustLeaveBalanceFormValues
): AdjustLeaveLedgerInput {
  const halfUnits = parseHalfUnits(values.halfUnitsText)
  if (halfUnits === null) {
    // Unreachable from the form: createAdjustLeaveBalanceFormSchema already
    // reports an unparseable value with `validation.adjustmentDaysInvalid`,
    // and this mapper only runs on validated values. The message is a machine
    // code, never prose (#1176).
    throw new Error("leave-adjustment-days-invalid")
  }
  return {
    employeeId,
    leaveTypeId,
    entryType: "ADJUSTMENT",
    quantityHalfUnits: halfUnits,
    reason: values.reason,
    effectiveDate: values.effectiveDate,
  }
}

export function getAdjustLeaveBalanceDefaults(): AdjustLeaveBalanceFormInput {
  return {
    halfUnitsText: "",
    reason: "",
    effectiveDate: new Date().toISOString().slice(0, 10),
  }
}
