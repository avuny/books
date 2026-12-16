import { z } from "@avuny/zod"
import { OPPORTUNITY_OPEN_STAGES } from "@avuny/contracts/opportunity"

import type { OpportunityFormValidationStrings } from "./opportunity-form-validation.js"

/**
 * The advance form builds its schema from `copy.validation`
 * (already-translated strings, see `opportunity-form-validation.ts`).
 * Same shape as `MoveStageSchema` in `@avuny/contracts/opportunity`,
 * which stays the source of truth for the API body.
 */
export function createAdvanceOpportunityFormSchema(
  validation: OpportunityFormValidationStrings
) {
  return z.object({
    stage: z.enum(OPPORTUNITY_OPEN_STAGES, {
      message: validation.stageInvalid,
    }),
  })
}
