import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeBranch,
  useBranch,
  useUpdateBranchMutation,
} from "../org-structure-api.js"
import type { BranchDto } from "../types.js"
import { BranchForm } from "./branch-form.js"
import {
  getUpdateBranchDefaults,
  toUpdateBranchInput,
  type BranchFormValues,
} from "./org-structure-form-schema.js"
import { useBranchFormCopy } from "./use-org-structure-form-copy.js"

export type UpdateBranchProps = {
  orgId: string
  branchId: string
  onSuccess?: (branch: BranchDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateBranch({
  orgId,
  branchId,
  onSuccess,
}: UpdateBranchProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { branch, isLoading, error } = useBranch(orgId, branchId)
  const updateMutation = useUpdateBranchMutation(orgId)
  const copy = useBranchFormCopy("update")

  const handleSubmit = async (values: BranchFormValues) => {
    setServerError(null)
    try {
      const data = toUpdateBranchInput(values)

      const response = await updateMutation.mutateAsync({
        orgId,
        branchId,
        data,
      })
      onSuccess?.(normalizeBranch(response.data))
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

  if (!branch) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <BranchForm
      copy={copy}
      defaultValues={getUpdateBranchDefaults(branch)}

      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
