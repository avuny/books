import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeLead,
  useLead,
  useMemberNames,
  useMemberOptions,
  useUpdateLeadMutation,
} from "../lead-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { LeadDto } from "../types.js"
import { LeadForm } from "./lead-form.js"
import {
  getUpdateLeadDefaults,
  toUpdateLeadInput,
  type LeadFormValues,
} from "./lead-form-schema.js"
import { useLeadFormCopy } from "./use-lead-form-copy.js"

export type UpdateLeadProps = {
  orgId: string
  leadId: string
  onSuccess?: (lead: LeadDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateLead({ orgId, leadId, onSuccess }: UpdateLeadProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { lead, isLoading, error } = useLead(orgId, leadId)
  const updateMutation = useUpdateLeadMutation(orgId)
  const copy = useLeadFormCopy("update")
  const ownerSource = useMemberOptions(orgId)
  const ownerCombobox = useAsyncComboboxCopy()
  const { getOwnerName } = useMemberNames(orgId)
  const ownerName = lead ? getOwnerName(lead.ownerId) : null

  const handleSubmit = async (values: LeadFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        leadId,
        data: toUpdateLeadInput(values),
      })
      onSuccess?.(normalizeLead(response.data))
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

  if (!lead) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <LeadForm
      copy={copy}
      defaultValues={getUpdateLeadDefaults(lead)}
      ownerSource={ownerSource}
      ownerCombobox={ownerCombobox}
      ownerInitialOption={
        ownerName ? { id: lead.ownerId, name: ownerName } : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
