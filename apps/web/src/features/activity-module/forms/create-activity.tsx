import { useState } from "react"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeActivity,
  useCreateActivityMutation,
  useLeadOptionsSource,
  useMemberOptions,
  useOpportunityOptionsSource,
} from "../activity-api.js"
import type { ActivityDto, ActivityParentKind } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { CreateActivityForm } from "./create-activity-form.js"
import {
  getCreateActivityDefaults,
  toCreateActivityInput,
  type CreateActivityFormValues,
} from "./activity-form-schema.js"
import { useActivityFormCopy } from "./use-activity-form-copy.js"

type CreateActivityProps = {
  orgId: string
  /** When set, the parent is fixed and its picker is hidden. */
  fixedParent?: { kind: ActivityParentKind; id: string } | null
  /** Prefill the assignee (defaults to the parent owner on the server). */
  assigneeId?: string | null
  onSuccess?: (activity: ActivityDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateActivity({
  orgId,
  fixedParent,
  assigneeId,
  onSuccess,
}: CreateActivityProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateActivityMutation(orgId)
  const copy = useActivityFormCopy("create")
  const comboboxCopy = useAsyncComboboxCopy()
  const leadSource = useLeadOptionsSource(orgId)
  const opportunitySource = useOpportunityOptionsSource(orgId)
  const assigneeSource = useMemberOptions(orgId)

  const handleSubmit = async (values: CreateActivityFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateActivityInput(values),
      })
      onSuccess?.(normalizeActivity(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <CreateActivityForm
      copy={copy}
      defaultValues={getCreateActivityDefaults(fixedParent, assigneeId)}
      fixedParent={fixedParent}
      leadSource={leadSource}
      opportunitySource={opportunitySource}
      assigneeSource={assigneeSource}
      comboboxCopy={comboboxCopy}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
