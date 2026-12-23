import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  CompleteChecklistInstanceItemFormSchema,
  type CompleteChecklistInstanceItemFormInput,
  type CompleteChecklistInstanceItemFormValues,
} from "./complete-checklist-instance-item-form-schema.js"
import type { CompleteChecklistInstanceItemFormCopy } from "./complete-checklist-instance-item-form-types.js"

export type CompleteChecklistInstanceItemFormProps = {
  copy: CompleteChecklistInstanceItemFormCopy
  defaultValues: CompleteChecklistInstanceItemFormInput
  onSubmit: (values: CompleteChecklistInstanceItemFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CompleteChecklistInstanceItemForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: CompleteChecklistInstanceItemFormProps) {
  const form = useForm<
    CompleteChecklistInstanceItemFormInput,
    unknown,
    CompleteChecklistInstanceItemFormValues
  >({
    resolver: zodResolver(CompleteChecklistInstanceItemFormSchema),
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
          name="note"
          copy={copy.note}
          disabled={isPending}
        />
        <SubmitButton
          loading={isPending}
          label={copy.submit}
          loadingLabel={copy.submitting}
        />
      </form>
    </FormShell>
  )
}
