import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateFinalSettlementLineMutation } from "../onboarding-api.js"
import type { FinalSettlementLineDto } from "../types.js"
import { FinalSettlementLineForm } from "./final-settlement-line-form.js"
import {
  getCreateFinalSettlementLineDefaults,
  toCreateFinalSettlementLineInput,
  type FinalSettlementLineFormValues,
} from "./final-settlement-line-form-schema.js"
import { useFinalSettlementLineFormCopy } from "./use-final-settlement-line-form-copy.js"

export type CreateFinalSettlementLineProps = {
  orgId: string
  settlementId: string
  onSuccess?: (line: FinalSettlementLineDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateFinalSettlementLine({
  orgId,
  settlementId,
  onSuccess,
}: CreateFinalSettlementLineProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateFinalSettlementLineMutation(orgId)
  const copy = useFinalSettlementLineFormCopy("create")

  const handleSubmit = async (values: FinalSettlementLineFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        settlementId,
        data: toCreateFinalSettlementLineInput(values),
      })
      onSuccess?.(res.data as FinalSettlementLineDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <FinalSettlementLineForm
      copy={copy}
      defaultValues={getCreateFinalSettlementLineDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
