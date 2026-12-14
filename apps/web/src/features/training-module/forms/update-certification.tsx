
import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCertification,
  useUpdateCertificationMutation,
} from "../training-api.js"
import type { CertificationDto } from "../types.js"
import { UpdateCertificationForm } from "./certification-form.js"
import {
  getUpdateCertificationDefaults,
  toUpdateCertificationInput,
  type UpdateCertificationFormValues,
} from "./certification-form-schema.js"
import { useCertificationFormCopy } from "./use-certification-form-copy.js"

export type UpdateCertificationProps = {
  orgId: string
  certificationId: string
  onSuccess?: (certification: CertificationDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// The detail fetch carries certificateNumber (detail-only, D-TRN-14),
// which the list item deliberately omits.
export function UpdateCertification({
  orgId,
  certificationId,
  onSuccess,
}: UpdateCertificationProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { certification, isLoading, isError } = useCertification(
    orgId,
    certificationId,
  )
  const updateMutation = useUpdateCertificationMutation(orgId)
  const copy = useCertificationFormCopy("update")

  if (isLoading) return null
  if (isError || !certification) return null

  const handleSubmit = async (values: UpdateCertificationFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        certificationId,
        data: toUpdateCertificationInput(values),
      })
      onSuccess?.(res.data as CertificationDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateCertificationForm
      copy={copy}
      defaultValues={getUpdateCertificationDefaults(certification)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
