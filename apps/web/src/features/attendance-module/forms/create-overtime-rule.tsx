import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeOvertimeRule,
  useCreateOvertimeRuleMutation,
} from "../attendance-api.js"
import type { OvertimeRuleDto } from "../types.js"
import {
  getCreateOvertimeRuleDefaults,
  toCreateOvertimeRuleInput,
  type OvertimeRuleFormValues,
} from "./attendance-form-schema.js"
import { OvertimeRuleForm } from "./overtime-rule-form.js"
import { useOvertimeRuleFormCopy } from "./use-attendance-form-copy.js"

export type CreateOvertimeRuleProps = {
  orgId: string
  onSuccess?: (rule: OvertimeRuleDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateOvertimeRule({
  orgId,
  onSuccess,
}: CreateOvertimeRuleProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateOvertimeRuleMutation(orgId)
  const copy = useOvertimeRuleFormCopy("create")

  const handleSubmit = async (values: OvertimeRuleFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateOvertimeRuleInput(values),
      })
      onSuccess?.(normalizeOvertimeRule(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <OvertimeRuleForm
      copy={copy}
      defaultValues={getCreateOvertimeRuleDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
