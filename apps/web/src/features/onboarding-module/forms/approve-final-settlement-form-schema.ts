import { z } from "@avuny/zod"
import { FINAL_SETTLEMENT_APPROVAL_NOTE_MAX_LENGTH } from "@avuny/contracts/onboarding"

import type { ApproveFinalSettlementInput } from "../types.js"

export const ApproveFinalSettlementFormSchema = z.object({
  approvalNote: z
    .string()
    .trim()
    .max(FINAL_SETTLEMENT_APPROVAL_NOTE_MAX_LENGTH)
    .nullish(),
})

export type ApproveFinalSettlementFormInput = z.input<
  typeof ApproveFinalSettlementFormSchema
>
export type ApproveFinalSettlementFormValues = z.output<
  typeof ApproveFinalSettlementFormSchema
>

export function getApproveFinalSettlementDefaults(): ApproveFinalSettlementFormInput {
  return { approvalNote: null }
}

export function toApproveFinalSettlementInput(
  values: ApproveFinalSettlementFormValues,
): ApproveFinalSettlementInput {
  return { approvalNote: values.approvalNote ?? null }
}
