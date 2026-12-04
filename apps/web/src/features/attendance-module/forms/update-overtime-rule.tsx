import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeOvertimeRule,
  useOvertimeRule,
  useUpdateOvertimeRuleMutation,
} from "../attendance-api.js"
import type { OvertimeRuleDto } from "../types.js"
import {
  getUpdateOvertimeRuleDefaults,
  toUpdateOvertimeRuleInput,
  type OvertimeRuleFormValues,
} from "./attendance-form-schema.js"
import { OvertimeRuleForm } from "./overtime-rule-form.js"
import { useOvertimeRuleFormCopy } from "./use-attendance-form-copy.js"

export type UpdateOvertimeRuleProps = {
  orgId: string
  ruleId: string
  onSuccess?: (rule: OvertimeRuleDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateOvertimeRule({
  orgId,
  ruleId,
  onSuccess,
}: UpdateOvertimeRuleProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { rule, isLoading, error } = useOvertimeRule(orgId, ruleId)
  const updateMutation = useUpdateOvertimeRuleMutation(orgId)
  const copy = useOvertimeRuleFormCopy("update")

  const handleSubmit = async (values: OvertimeRuleFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        ruleId,
        data: toUpdateOvertimeRuleInput(values),
      })
      onSuccess?.(normalizeOvertimeRule(response.data))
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

  if (!rule) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <OvertimeRuleForm
      copy={copy}
      defaultValues={getUpdateOvertimeRuleDefaults(rule)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
