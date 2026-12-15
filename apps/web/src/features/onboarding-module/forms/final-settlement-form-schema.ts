import { z } from "@avuny/zod"

import type { CreateFinalSettlementInput } from "../types.js"

export const FinalSettlementFormSchema = z.object({
  employeeId: z.string().uuid(),
})

export type FinalSettlementFormInput = z.input<
  typeof FinalSettlementFormSchema
>
export type FinalSettlementFormValues = z.output<
  typeof FinalSettlementFormSchema
>

export function getCreateFinalSettlementDefaults(): FinalSettlementFormInput {
  return { employeeId: "" }
}

export function toCreateFinalSettlementInput(
  values: FinalSettlementFormValues,
): CreateFinalSettlementInput {
  return { employeeId: values.employeeId }
}
