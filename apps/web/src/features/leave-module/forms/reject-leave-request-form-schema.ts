import { z } from "@avuny/zod"

import type { LeaveFormValidationStrings } from "./leave-form-validation.js"

/**
 * The reject form builds its schema from `copy.validation`
 * (already-translated strings, see `leave-form-validation.ts`).
 */
export function createRejectLeaveRequestFormSchema(
  validation: LeaveFormValidationStrings
) {
  return z.object({
    reason: z.string().trim().min(1, validation.rejectReasonRequired),
  })
}
