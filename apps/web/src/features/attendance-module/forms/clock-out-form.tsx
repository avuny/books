import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  clockOutFormSchema,
  type ClockOutFormInput,
  type ClockOutFormValues,
} from "./attendance-form-schema.js"
import type { ClockOutFormCopy } from "./attendance-form-types.js"

export type ClockOutFormProps = {
  copy: ClockOutFormCopy
  defaultValues: ClockOutFormInput
  onSubmit: (values: ClockOutFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ClockOutForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: ClockOutFormProps) {
  const schema = useMemo(
    () => clockOutFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<ClockOutFormInput, unknown, ClockOutFormValues>({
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
          name="checkOutAt"
          copy={copy.checkOutAt}
          type="time"
          autoFocus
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
