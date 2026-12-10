import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateOfferMutation } from "../recruitment-api.js"
import type { OfferDto } from "../types.js"
import { OfferForm } from "./offer-form.js"
import {
  getCreateOfferDefaults,
  toCreateOfferInput,
  type OfferFormValues,
} from "./offer-form-schema.js"
import { useOfferFormCopy } from "./use-offer-form-copy.js"

export type CreateOfferProps = {
  orgId: string
  applicationId: string
  onSuccess?: (offer: OfferDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateOffer({
  orgId,
  applicationId,
  onSuccess,
}: CreateOfferProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateOfferMutation(orgId)
  const copy = useOfferFormCopy("create")

  const handleSubmit = async (values: OfferFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        applicationId,
        data: toCreateOfferInput(values),
      })
      onSuccess?.(res.data as OfferDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <OfferForm
      copy={copy}
      defaultValues={getCreateOfferDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
