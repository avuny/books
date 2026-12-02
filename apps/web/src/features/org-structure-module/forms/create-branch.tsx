import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeBranch,
  useCreateBranchMutation,
} from "../org-structure-api.js"
import type { BranchDto } from "../types.js"
import { BranchForm } from "./branch-form.js"
import {
  getCreateBranchDefaults,
  toCreateBranchInput,
  type BranchFormValues,
} from "./org-structure-form-schema.js"
import { useBranchFormCopy } from "./use-org-structure-form-copy.js"

export type CreateBranchProps = {
  orgId: string
  onSuccess?: (branch: BranchDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateBranch({ orgId, onSuccess }: CreateBranchProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateBranchMutation(orgId)
  const copy = useBranchFormCopy("create")

  const handleSubmit = async (values: BranchFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateBranchInput(values),
      })
      onSuccess?.(normalizeBranch(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <BranchForm
      copy={copy}
      defaultValues={getCreateBranchDefaults()}

      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
