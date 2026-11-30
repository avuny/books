import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeOpportunity,
  useCreateOpportunityMutation,
  useCurrentUser,
  useLeadOptionsSource,
  useMemberOptions,
} from "../opportunity-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { OpportunityDto } from "../types.js"
import { OpportunityForm } from "./opportunity-form.js"
import {
  getCreateOpportunityDefaults,
  toCreateOpportunityInput,
  type OpportunityFormValues,
} from "./opportunity-form-schema.js"
import { useOpportunityFormCopy } from "./use-opportunity-form-copy.js"

export type CreateOpportunityProps = {
  orgId: string
  onSuccess?: (opportunity: OpportunityDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateOpportunity({
  orgId,
  onSuccess,
}: CreateOpportunityProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateOpportunityMutation(orgId)
  const copy = useOpportunityFormCopy("create")
  const leadSource = useLeadOptionsSource(orgId)
  const ownerSource = useMemberOptions(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const { userId, name } = useCurrentUser()

  const handleSubmit = async (values: OpportunityFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateOpportunityInput(values),
      })
      onSuccess?.(normalizeOpportunity(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <OpportunityForm
      copy={copy}
      defaultValues={getCreateOpportunityDefaults(userId)}
      leadSource={leadSource}
      leadCombobox={comboboxCopy}
      ownerSource={ownerSource}
      ownerCombobox={comboboxCopy}
      ownerInitialOption={userId && name ? { id: userId, name } : null}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
