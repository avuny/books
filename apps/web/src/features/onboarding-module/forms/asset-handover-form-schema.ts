import { z } from "@avuny/zod"
import { ASSET_HANDOVER_NOTE_MAX_LENGTH } from "@avuny/contracts/onboarding"

import type { CreateAssetHandoverInput } from "../types.js"

export const AssetHandoverFormSchema = z.object({
  assetId: z.string().uuid(),
  note: z
    .string()
    .trim()
    .max(ASSET_HANDOVER_NOTE_MAX_LENGTH)
    .nullish(),
})

export type AssetHandoverFormInput = z.input<typeof AssetHandoverFormSchema>
export type AssetHandoverFormValues = z.output<typeof AssetHandoverFormSchema>

export function getCreateAssetHandoverDefaults(): AssetHandoverFormInput {
  return { assetId: "", note: null }
}

export function toCreateAssetHandoverInput(
  values: AssetHandoverFormValues,
): CreateAssetHandoverInput {
  return { assetId: values.assetId, note: values.note ?? null }
}
