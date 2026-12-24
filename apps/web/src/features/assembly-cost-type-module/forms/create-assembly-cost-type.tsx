import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyCostTypeCurrencyDigits,
  useAssemblyCostTypeExpenseAccounts,
  useCreateAssemblyCostTypeMutation,
} from "../assembly-cost-type-api"
import type { AssemblyCostTypeDto } from "../types"
import {
  CreateAssemblyCostTypeForm,
  type CreateAssemblyCostTypeFormValues,
} from "./create-assembly-cost-type-form"
import { toCreateAssemblyCostTypeInput } from "./assembly-cost-type-form-schema"
import { useAssemblyCostTypeFormCopy } from "./use-assembly-cost-type-form-copy"

type CreateAssemblyCostTypeProps = {
  orgId: string
  onSuccess?: (costType: AssemblyCostTypeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateAssemblyCostType({
  orgId,
  onSuccess,
}: CreateAssemblyCostTypeProps) {
  const [serverError, setServerError] = useState<string | null>(null)

  const createMutation = useCreateAssemblyCostTypeMutation(orgId)
  const digits = useAssemblyCostTypeCurrencyDigits(orgId)
  const { options: expenseAccountOptions } =
    useAssemblyCostTypeExpenseAccounts(orgId)
  const copy = useAssemblyCostTypeFormCopy("create", expenseAccountOptions)

  // Called only when Zod validation passes (react-hook-form guards the fields)
  const handleSubmit = async (values: CreateAssemblyCostTypeFormValues) => {
    setServerError(null)
    const input = toCreateAssemblyCostTypeInput(values, digits)
    if ("invalid" in input) {
      setServerError(copy.invalidRate)
      return
    }
    try {
      const response = await createMutation.mutateAsync({ orgId, data: input })
      onSuccess?.(response.data as AssemblyCostTypeDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <CreateAssemblyCostTypeForm
      copy={copy}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
