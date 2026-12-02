import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeCampaign,
  useCreateCampaignMutation,
  useCurrentUser,
  useMemberOptions,
} from "../campaign-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { CampaignDto } from "../types.js"
import { CampaignForm } from "./campaign-form.js"
import {
  getCreateCampaignDefaults,
  toCreateCampaignInput,
  type CampaignFormValues,
} from "./campaign-form-schema.js"
import { useCampaignFormCopy } from "./use-campaign-form-copy.js"

export type CreateCampaignProps = {
  orgId: string
  onSuccess?: (campaign: CampaignDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateCampaign({ orgId, onSuccess }: CreateCampaignProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateCampaignMutation(orgId)
  const copy = useCampaignFormCopy("create")
  const ownerSource = useMemberOptions(orgId)
  const ownerCombobox = useAsyncComboboxCopy()
  const { userId, name } = useCurrentUser()

  const handleSubmit = async (values: CampaignFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateCampaignInput(values),
      })
      onSuccess?.(normalizeCampaign(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <CampaignForm
      copy={copy}
      defaultValues={getCreateCampaignDefaults(userId)}
      ownerSource={ownerSource}
      ownerCombobox={ownerCombobox}
      ownerInitialOption={userId && name ? { id: userId, name } : null}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
