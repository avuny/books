import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useFinalSettlementLine,
  useUpdateFinalSettlementLineMutation,
} from "../onboarding-api.js"
import type { FinalSettlementLineDto } from "../types.js"
import { UpdateFinalSettlementLineForm } from "./final-settlement-line-form.js"
import {
  getUpdateFinalSettlementLineDefaults,
  toUpdateFinalSettlementLineInput,
  type UpdateFinalSettlementLineFormValues,
} from "./final-settlement-line-form-schema.js"
import { useFinalSettlementLineFormCopy } from "./use-final-settlement-line-form-copy.js"

export type UpdateFinalSettlementLineProps = {
  orgId: string
  settlementId: string
  lineId: string
  onSuccess?: (line: FinalSettlementLineDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateFinalSettlementLine({
  orgId,
  settlementId,
  lineId,
  onSuccess,
}: UpdateFinalSettlementLineProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { line, isLoading, isError } = useFinalSettlementLine(
    orgId,
    settlementId,
    lineId,
  )
  const updateMutation = useUpdateFinalSettlementLineMutation(orgId)
  const copy = useFinalSettlementLineFormCopy("update")

  if (isLoading) return null
  if (isError || !line) return null

  const handleSubmit = async (values: UpdateFinalSettlementLineFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        settlementId,
        lineId,
        data: toUpdateFinalSettlementLineInput(values),
      })
      onSuccess?.(res.data as FinalSettlementLineDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateFinalSettlementLineForm
      copy={copy}
      defaultValues={getUpdateFinalSettlementLineDefaults(line)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
