import { useState } from "react"

import { Skeleton } from "@workspace/ui/components/skeleton"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyCostType,
  useAssemblyCostTypeCurrencyDigits,
  useAssemblyCostTypeExpenseAccounts,
  useUpdateAssemblyCostTypeMutation,
} from "../assembly-cost-type-api"
import { fromMinorUnits } from "../lib"
import type { AssemblyCostTypeDto } from "../types"
import { toUpdateAssemblyCostTypeInput } from "./assembly-cost-type-form-schema"
import {
  UpdateAssemblyCostTypeForm,
  type UpdateAssemblyCostTypeFormValues,
} from "./update-assembly-cost-type-form"
import { useAssemblyCostTypeFormCopy } from "./use-assembly-cost-type-form-copy"

type UpdateAssemblyCostTypeProps = {
  orgId: string
  costTypeId: string
  onSuccess?: (costType: AssemblyCostTypeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateAssemblyCostType({
  orgId,
  costTypeId,
  onSuccess,
}: UpdateAssemblyCostTypeProps) {
  const [serverError, setServerError] = useState<string | null>(null)

  const { costType, isLoading, error } = useAssemblyCostType(orgId, costTypeId)
  const updateMutation = useUpdateAssemblyCostTypeMutation(orgId)
  const digits = useAssemblyCostTypeCurrencyDigits(orgId)
  const { options: expenseAccountOptions } =
    useAssemblyCostTypeExpenseAccounts(orgId)
  const copy = useAssemblyCostTypeFormCopy("update", expenseAccountOptions)

  const handleSubmit = async (values: UpdateAssemblyCostTypeFormValues) => {
    setServerError(null)
    const input = toUpdateAssemblyCostTypeInput(values, digits)
    if ("invalid" in input) {
      setServerError(copy.invalidRate)
      return
    }
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        id: costTypeId,
        data: input,
      })
      onSuccess?.(response.data as AssemblyCostTypeDto)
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
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  if (!costType) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <UpdateAssemblyCostTypeForm
      copy={copy}
      initialValues={{
        name: costType.name,
        kind: costType.kind,
        expenseAccountId: costType.expenseAccountId ?? "",
        rate: costType.defaultRateMinor
          ? fromMinorUnits(costType.defaultRateMinor, digits)
          : "",
        unitLabel: costType.unitLabel ?? "",
        notes: costType.notes ?? "",
      }}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
