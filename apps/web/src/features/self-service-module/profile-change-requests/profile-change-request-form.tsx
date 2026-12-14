import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"

import {
  CreateProfileChangeRequestFormSchema,
  type ProfileChangeRequestFormInput,
  type ProfileChangeRequestFormValues,
} from "./profile-change-request-form-schema.js"
import type { ProfileChangeRequestFormCopy } from "./profile-change-request-form-types.js"

export type ProfileChangeRequestFormProps = {
  copy: ProfileChangeRequestFormCopy
  defaultValues: ProfileChangeRequestFormInput
  onSubmit: (values: ProfileChangeRequestFormValues) => void
  onCancel: () => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ProfileChangeRequestForm({
  copy,
  defaultValues,
  onSubmit,
  onCancel,
  isPending,
  errorMessage,
}: ProfileChangeRequestFormProps) {
  const form = useForm<
    ProfileChangeRequestFormInput,
    unknown,
    ProfileChangeRequestFormValues
  >({
    resolver: zodResolver(CreateProfileChangeRequestFormSchema),
    defaultValues,
  })

  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={errorMessage}
    >
      <form
        onSubmit={form.handleSubmit((values) => onSubmit(values))}
        noValidate
        className="space-y-6"
      >
        <SelectField
          control={form.control}
          name="field"
          copy={copy.field}
          options={copy.field.options}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="proposedValue"
          copy={copy.proposedValue}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />

        <div className="flex flex-col gap-2">
          <SubmitButton
            className="w-full"
            loading={isPending}
            label={copy.submitLabel}
            loadingLabel={copy.submittingLabel}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={isPending}
          >
            {copy.cancelLabel}
          </Button>
        </div>
      </form>
    </FormShell>
  )
}
