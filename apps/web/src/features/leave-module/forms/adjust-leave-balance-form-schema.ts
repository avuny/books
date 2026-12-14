import { z } from "@avuny/zod"
import {
  LEAVE_ADJUSTMENT_REASON_MAX_LENGTH,
  LEAVE_ADJUSTMENT_REASON_MIN_LENGTH,
} from "@avuny/contracts/leave"

import { parseHalfUnits } from "../lib/leave-days.js"
import type { AdjustLeaveLedgerInput } from "../types.js"

// Adjustment input is whole or half days as text ("2", "2.5", "-1.5").
// The container converts it to integer half-day units; the API never
// receives a float (see `lib/leave-days.ts`). The adjustment is always
// an ADJUSTMENT row (the form never posts ACCRUAL / CARRY_OVER rows)
// and always carries an effective date (the API requires one).
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export const AdjustLeaveBalanceFormSchema = z.object({
  halfUnitsText: z
    .string()
    .trim()
    .refine((value) => parseHalfUnits(value) !== null, {
      message: "Enter whole or half days, for example 2 or -1.5",
    })
    .refine((value) => parseHalfUnits(value) !== 0, {
      message: "An adjustment of zero days changes nothing",
    }),
  reason: z
    .string()
    .trim()
    .min(LEAVE_ADJUSTMENT_REASON_MIN_LENGTH)
    .max(LEAVE_ADJUSTMENT_REASON_MAX_LENGTH),
  effectiveDate: z.string().trim().regex(DATE_PATTERN, "Invalid date"),
})

export type AdjustLeaveBalanceFormInput = z.input<
  typeof AdjustLeaveBalanceFormSchema
>

export type AdjustLeaveBalanceFormValues = z.output<
  typeof AdjustLeaveBalanceFormSchema
>

export function toAdjustLeaveLedgerInput(
  employeeId: string,
  leaveTypeId: string,
  values: AdjustLeaveBalanceFormValues,
): AdjustLeaveLedgerInput {
  const halfUnits = parseHalfUnits(values.halfUnitsText)
  if (halfUnits === null) {
    throw new Error("Invalid adjustment days")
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
