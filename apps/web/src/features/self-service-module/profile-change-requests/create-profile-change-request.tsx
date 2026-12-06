import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateProfileChangeRequestMutation } from "../self-service-api.js"
import { PROFILE_CHANGE_FIELDS } from "../types.js"
import { ProfileChangeRequestForm } from "./profile-change-request-form.js"
import {
  getCreateProfileChangeRequestDefaults,
  toCreateProfileChangeRequestInput,
  type ProfileChangeRequestFormValues,
} from "./profile-change-request-form-schema.js"

export type CreateProfileChangeRequestProps = {
  orgId: string
  onSuccess?: () => void
  onCancel: () => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateProfileChangeRequest({
  orgId,
  onSuccess,
  onCancel,
}: CreateProfileChangeRequestProps) {
  const { t } = useTranslation("self-service")
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateProfileChangeRequestMutation(orgId)

  const handleSubmit = async (values: ProfileChangeRequestFormValues) => {
    setServerError(null)
    try {
      await createMutation.mutateAsync({
        orgId,
        data: toCreateProfileChangeRequestInput(values),
      })
      onSuccess?.()
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ProfileChangeRequestForm
      copy={{
        title: t("changeRequests.createTitle"),
        description: t("changeRequests.createDescription"),
        field: {
          label: t("changeRequests.form.field.label"),
          description: t("changeRequests.form.field.hint"),
          options: PROFILE_CHANGE_FIELDS.map((field) => ({
            value: field,
            label: t(`changeRequests.fieldLabels.${field}`),
          })),
        },
        proposedValue: {
          label: t("changeRequests.form.proposedValue.label"),
          description: t("changeRequests.form.proposedValue.hint"),
          placeholder: t("changeRequests.form.proposedValue.placeholder"),
        },
        submitLabel: t("changeRequests.form.submitLabel"),
        submittingLabel: t("changeRequests.form.submittingLabel"),
        cancelLabel: t("actions.cancel"),
      }}
      defaultValues={getCreateProfileChangeRequestDefaults()}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
