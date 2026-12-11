import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateAssetHandoverMutation } from "../onboarding-api.js"
import type { AssetHandoverDto } from "../types.js"
import { AssetHandoverForm } from "./asset-handover-form.js"
import {
  getCreateAssetHandoverDefaults,
  toCreateAssetHandoverInput,
  type AssetHandoverFormValues,
} from "./asset-handover-form-schema.js"
import { useAssetHandoverFormCopy } from "./use-asset-handover-form-copy.js"

export type CreateAssetHandoverProps = {
  orgId: string
  instanceId: string
  onSuccess?: (handover: AssetHandoverDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateAssetHandover({
  orgId,
  instanceId,
  onSuccess,
}: CreateAssetHandoverProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateAssetHandoverMutation(orgId)
  const copy = useAssetHandoverFormCopy()

  const handleSubmit = async (values: AssetHandoverFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        instanceId,
        data: toCreateAssetHandoverInput(values),
      })
      onSuccess?.(res.data as AssetHandoverDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <AssetHandoverForm
      copy={copy}
      defaultValues={getCreateAssetHandoverDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
