import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeLead,
  useCreateLeadMutation,
  useCurrentUser,
  useMemberOptions,
} from "../lead-api.js"
import { useCampaignOptions } from "@/features/campaign-module/options"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { LeadDto } from "../types.js"
import { LeadForm } from "./lead-form.js"
import {
  getCreateLeadDefaults,
  toCreateLeadInput,
  type LeadFormValues,
} from "./lead-form-schema.js"
import { useLeadFormCopy } from "./use-lead-form-copy.js"

export type CreateLeadProps = {
  orgId: string
  onSuccess?: (lead: LeadDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateLead({ orgId, onSuccess }: CreateLeadProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateLeadMutation(orgId)
  const copy = useLeadFormCopy("create")
  const ownerSource = useMemberOptions(orgId)
  const ownerCombobox = useAsyncComboboxCopy()
  const campaignSource = useCampaignOptions(orgId)
  const campaignCombobox = useAsyncComboboxCopy()
  const { userId, name } = useCurrentUser()

  const handleSubmit = async (values: LeadFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateLeadInput(values),
      })
      onSuccess?.(normalizeLead(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <LeadForm
      copy={copy}
      defaultValues={getCreateLeadDefaults(userId)}
      ownerSource={ownerSource}
      ownerCombobox={ownerCombobox}
      ownerInitialOption={userId && name ? { id: userId, name } : null}
      campaignSource={campaignSource}
      campaignCombobox={campaignCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
