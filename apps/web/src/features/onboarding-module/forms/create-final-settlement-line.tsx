import { useMemo, useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useExpenseAdvanceOptions,
  useExpenseLoanOptions,
} from "../../expenses-module/expenses-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useCreateFinalSettlementLineMutation } from "../onboarding-api.js"
import type { FinalSettlementLineDto } from "../types.js"
import {
  FinalSettlementLineForm,
  type FinalSettlementLineSourceOptions,
} from "./final-settlement-line-form.js"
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
  // #2049: the settlement's source picker. Loans and advances are the two
  // types with a source row and an options endpoint; the leave type keeps
  // its text field until the leave module's source is wired here, and
  // MANUAL has no source row at all.
  const loanOptions = useExpenseLoanOptions(orgId)
  const advanceOptions = useExpenseAdvanceOptions(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const sourceOptions = useMemo<FinalSettlementLineSourceOptions>(
    () => ({
      comboboxCopy,
      sources: { LOAN: loanOptions, ADVANCE: advanceOptions },
    }),
    [advanceOptions, comboboxCopy, loanOptions],
  )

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
      sourceOptions={sourceOptions}
    />
  )
}
