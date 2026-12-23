import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateFinalSettlementMutation } from "../onboarding-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useEmployeeOptionsSource } from "../../lib/options/use-employee-options-source.js"
import type { FinalSettlementDto } from "../types.js"
import { FinalSettlementForm } from "./final-settlement-form.js"
import {
  getCreateFinalSettlementDefaults,
  toCreateFinalSettlementInput,
  type FinalSettlementFormValues,
} from "./final-settlement-form-schema.js"
import { useFinalSettlementFormCopy } from "./use-final-settlement-form-copy.js"

export type CreateFinalSettlementProps = {
  orgId: string
  onSuccess?: (settlement: FinalSettlementDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateFinalSettlement({
  orgId,
  onSuccess,
}: CreateFinalSettlementProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateFinalSettlementMutation(orgId)
  const copy = useFinalSettlementFormCopy()
  const employeeSource = useEmployeeOptionsSource(orgId)
  const employeeCombobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: FinalSettlementFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateFinalSettlementInput(values),
      })
      onSuccess?.(res.data as FinalSettlementDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <FinalSettlementForm
      copy={copy}
      defaultValues={getCreateFinalSettlementDefaults()}
      employeeSource={employeeSource}
      employeeCombobox={employeeCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
