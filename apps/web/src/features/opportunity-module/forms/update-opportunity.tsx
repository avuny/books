import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeOpportunity,
  useLeadNames,
  useLeadOptionsSource,
  useMemberNames,
  useMemberOptions,
  useOpportunity,
  useUpdateOpportunityMutation,
} from "../opportunity-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { OpportunityDto } from "../types.js"
import { OpportunityForm } from "./opportunity-form.js"
import {
  getUpdateOpportunityDefaults,
  toUpdateOpportunityInput,
  type OpportunityFormValues,
} from "./opportunity-form-schema.js"
import { useOpportunityFormCopy } from "./use-opportunity-form-copy.js"

export type UpdateOpportunityProps = {
  orgId: string
  opportunityId: string
  onSuccess?: (opportunity: OpportunityDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateOpportunity({
  orgId,
  opportunityId,
  onSuccess,
}: UpdateOpportunityProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { opportunity, isLoading, error } = useOpportunity(orgId, opportunityId)
  const updateMutation = useUpdateOpportunityMutation(orgId)
  const copy = useOpportunityFormCopy("update")
  const leadSource = useLeadOptionsSource(orgId)
  const ownerSource = useMemberOptions(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const { getOwnerName } = useMemberNames(orgId)
  const { getLeadName } = useLeadNames(orgId)
  const ownerName = opportunity ? getOwnerName(opportunity.ownerId) : null
  const leadName = opportunity ? getLeadName(opportunity.leadId) : null

  const handleSubmit = async (values: OpportunityFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        opportunityId,
        data: toUpdateOpportunityInput(values),
      })
      onSuccess?.(normalizeOpportunity(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  if (isLoading) {
    return (
      <div className="grid gap-4" aria-busy>
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    )
  }

  if (!opportunity) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <OpportunityForm
      copy={copy}
      defaultValues={getUpdateOpportunityDefaults(opportunity)}
      leadSource={leadSource}
      leadCombobox={comboboxCopy}
      ownerSource={ownerSource}
      ownerCombobox={comboboxCopy}
      leadInitialOption={
        leadName ? { id: opportunity.leadId, name: leadName } : null
      }
      ownerInitialOption={
        ownerName ? { id: opportunity.ownerId, name: ownerName } : null
      }
      leadDisplayName={leadName}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
