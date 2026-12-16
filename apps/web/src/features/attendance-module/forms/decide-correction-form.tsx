import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  decideCorrectionFormSchema,
  type DecideCorrectionFormInput,
  type DecideCorrectionFormValues,
} from "./attendance-form-schema.js"
import type { DecideCorrectionFormCopy } from "./attendance-form-types.js"

export type DecideCorrectionFormProps = {
  copy: DecideCorrectionFormCopy
  defaultValues: DecideCorrectionFormInput
  onSubmit: (values: DecideCorrectionFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function DecideCorrectionForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: DecideCorrectionFormProps) {
  const schema = useMemo(
    () => decideCorrectionFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    DecideCorrectionFormInput,
    unknown,
    DecideCorrectionFormValues
  >({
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
        <SelectField
          control={form.control}
          name="decision"
          copy={copy.decision}
          options={copy.decision.options}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="note"
          copy={copy.note}
          type="text"
          autoComplete="off"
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
