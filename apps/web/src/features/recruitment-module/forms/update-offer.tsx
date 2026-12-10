import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useOffer,
  useUpdateOfferMutation,
} from "../recruitment-api.js"
import type { OfferDto } from "../types.js"
import { OfferForm } from "./offer-form.js"
import {
  getUpdateOfferDefaults,
  toUpdateOfferInput,
  type OfferFormValues,
} from "./offer-form-schema.js"
import { useOfferFormCopy } from "./use-offer-form-copy.js"

export type UpdateOfferProps = {
  orgId: string
  offerId: string
  onSuccess?: (offer: OfferDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// Terms are editable only while DRAFT (D-REC-24); the server refuses otherwise.
export function UpdateOffer({ orgId, offerId, onSuccess }: UpdateOfferProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { offer, isLoading, isError } = useOffer(orgId, offerId)
  const updateMutation = useUpdateOfferMutation(orgId)
  const copy = useOfferFormCopy("update")

  if (isLoading) return null
  if (isError || !offer) return null

  const handleSubmit = async (values: OfferFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        offerId,
        data: toUpdateOfferInput(values),
      })
      onSuccess?.(res.data as OfferDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <OfferForm
      copy={copy}
      defaultValues={getUpdateOfferDefaults(offer)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
