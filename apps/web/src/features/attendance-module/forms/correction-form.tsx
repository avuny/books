import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  DatePickerField,
  FormShell,
  InputField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  createCorrectionFormSchema,
  type CorrectionFormInput,
  type CorrectionFormValues,
} from "./attendance-form-schema.js"
import type { CorrectionFormCopy } from "./attendance-form-types.js"

export type CorrectionFormProps = {
  copy: CorrectionFormCopy
  defaultValues: CorrectionFormInput
  onSubmit: (values: CorrectionFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CorrectionForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: CorrectionFormProps) {
  const schema = useMemo(
    () => createCorrectionFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<CorrectionFormInput, unknown, CorrectionFormValues>({
    resolver: zodResolver(schema),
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
        <InputField
          control={form.control}
          name="reason"
          copy={copy.reason}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <div className="grid gap-6 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="proposedCheckInAt"
            copy={copy.proposedCheckInAt}
            type="datetime-local"
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="proposedCheckOutAt"
            copy={copy.proposedCheckOutAt}
            type="datetime-local"
            disabled={isPending}
          />
        </div>
        <DatePickerField
          control={form.control}
          name="proposedWorkDate"
          copy={copy.proposedWorkDate}
          disabled={isPending}
        />
        <SubmitButton
          className="w-full"
          loading={isPending}
          label={copy.submitLabel}
          loadingLabel={copy.submittingLabel}
        />
      </form>
    </FormShell>
  )
}
