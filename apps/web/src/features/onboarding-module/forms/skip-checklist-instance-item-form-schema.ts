import { z } from "@avuny/zod"
import { CHECKLIST_ITEM_NOTE_MAX_LENGTH } from "@avuny/contracts/onboarding"

import type { SkipChecklistInstanceItemInput } from "../types.js"

export const SkipChecklistInstanceItemFormSchema = z.object({
  note: z
    .string()
    .trim()
    .max(CHECKLIST_ITEM_NOTE_MAX_LENGTH)
    .nullish(),
})

export type SkipChecklistInstanceItemFormInput = z.input<
  typeof SkipChecklistInstanceItemFormSchema
>
export type SkipChecklistInstanceItemFormValues = z.output<
  typeof SkipChecklistInstanceItemFormSchema
>

export function getSkipChecklistInstanceItemDefaults(): SkipChecklistInstanceItemFormInput {
  return { note: null }
}

export function toSkipChecklistInstanceItemInput(
  values: SkipChecklistInstanceItemFormValues,
): SkipChecklistInstanceItemInput {
  return { note: values.note ?? null }
}
