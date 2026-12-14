import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeCampaign,
  useCampaign,
  useMemberNames,
  useMemberOptions,
  useUpdateCampaignMutation,
} from "../campaign-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { CampaignDto } from "../types.js"
import { CampaignForm } from "./campaign-form.js"
import {
  getUpdateCampaignDefaults,
  toUpdateCampaignInput,
  type CampaignFormValues,
} from "./campaign-form-schema.js"
import { useCampaignFormCopy } from "./use-campaign-form-copy.js"

export type UpdateCampaignProps = {
  orgId: string
  campaignId: string
  onSuccess?: (campaign: CampaignDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateCampaign({
  orgId,
  campaignId,
  onSuccess,
}: UpdateCampaignProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { campaign, isLoading, error } = useCampaign(orgId, campaignId)
  const updateMutation = useUpdateCampaignMutation(orgId)
  const copy = useCampaignFormCopy("update")
  const ownerSource = useMemberOptions(orgId)
  const ownerCombobox = useAsyncComboboxCopy()
  const { getOwnerName } = useMemberNames(orgId)
  const ownerName = campaign ? getOwnerName(campaign.ownerId) : null

  const handleSubmit = async (values: CampaignFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        campaignId,
        data: toUpdateCampaignInput(values),
      })
      onSuccess?.(normalizeCampaign(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  if (isLoading) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    )
  }

  if (!campaign) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <CampaignForm
      copy={copy}
      defaultValues={getUpdateCampaignDefaults(campaign)}
      ownerSource={ownerSource}
      ownerCombobox={ownerCombobox}
      ownerInitialOption={
        ownerName ? { id: campaign.ownerId, name: ownerName } : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
