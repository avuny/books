import { z } from "@avuny/zod"
import { CHECKLIST_ITEM_NOTE_MAX_LENGTH } from "@avuny/contracts/onboarding"

import type { CompleteChecklistInstanceItemInput } from "../types.js"

export const CompleteChecklistInstanceItemFormSchema = z.object({
  note: z
    .string()
    .trim()
    .max(CHECKLIST_ITEM_NOTE_MAX_LENGTH)
    .nullish(),
})

export type CompleteChecklistInstanceItemFormInput = z.input<
  typeof CompleteChecklistInstanceItemFormSchema
>
export type CompleteChecklistInstanceItemFormValues = z.output<
  typeof CompleteChecklistInstanceItemFormSchema
>

export function getCompleteChecklistInstanceItemDefaults(): CompleteChecklistInstanceItemFormInput {
  return { note: null }
}

export function toCompleteChecklistInstanceItemInput(
  values: CompleteChecklistInstanceItemFormValues,
): CompleteChecklistInstanceItemInput {
  return { note: values.note ?? null }
}
