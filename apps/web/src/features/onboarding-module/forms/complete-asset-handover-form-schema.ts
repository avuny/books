import { z } from "@avuny/zod"
import { ASSET_HANDOVER_NOTE_MAX_LENGTH } from "@avuny/contracts/onboarding"

import type { CompleteAssetHandoverInput } from "../types.js"

export const CompleteAssetHandoverFormSchema = z.object({
  note: z
    .string()
    .trim()
    .max(ASSET_HANDOVER_NOTE_MAX_LENGTH)
    .nullish(),
})

export type CompleteAssetHandoverFormInput = z.input<
  typeof CompleteAssetHandoverFormSchema
>
export type CompleteAssetHandoverFormValues = z.output<
  typeof CompleteAssetHandoverFormSchema
>

export function getCompleteAssetHandoverDefaults(): CompleteAssetHandoverFormInput {
  return { note: null }
}

export function toCompleteAssetHandoverInput(
  values: CompleteAssetHandoverFormValues,
): CompleteAssetHandoverInput {
  return { note: values.note ?? null }
}
