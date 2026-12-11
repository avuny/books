
import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCourseOptions,
  useCreateCertificationMutation,
  useTrainingEmployeeOptions,
} from "../training-api.js"
import type { CertificationDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { CertificationForm } from "./certification-form.js"
import {
  getCreateCertificationDefaults,
  toCreateCertificationInput,
  type CertificationFormValues,
} from "./certification-form-schema.js"
import { useCertificationFormCopy } from "./use-certification-form-copy.js"

export type CreateCertificationProps = {
  orgId: string
  onSuccess?: (certification: CertificationDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateCertification({
  orgId,
  onSuccess,
}: CreateCertificationProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateCertificationMutation(orgId)
  const copy = useCertificationFormCopy("create")
  const employeeSource = useTrainingEmployeeOptions(orgId)
  const courseSource = useCourseOptions(orgId)
  const combobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: CertificationFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateCertificationInput(values),
      })
      onSuccess?.(res.data as CertificationDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <CertificationForm
      copy={copy}
      defaultValues={getCreateCertificationDefaults()}
      employeeSource={employeeSource}
      employeeCombobox={combobox}
      courseSource={courseSource}
      courseCombobox={combobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
