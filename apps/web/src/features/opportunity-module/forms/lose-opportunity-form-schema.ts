import { z } from "@avuny/zod"
import { OPPORTUNITY_LOST_REASON_MAX_LENGTH } from "@avuny/contracts/opportunity"

import type { OpportunityFormValidationStrings } from "./opportunity-form-validation.js"

/**
 * The lose form builds its schema from `copy.validation`
 * (already-translated strings, see `opportunity-form-validation.ts`).
 * Same bounds and rules as `LoseOpportunitySchema` in
 * `@avuny/contracts/opportunity`, which stays the source of truth for
 * the API body.
 */
export function createLoseOpportunityFormSchema(
  validation: OpportunityFormValidationStrings
) {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(1, validation.lostReasonRequired)
      .max(OPPORTUNITY_LOST_REASON_MAX_LENGTH, validation.lostReasonTooLong),
  })
}
