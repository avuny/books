import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  SkipChecklistInstanceItemFormSchema,
  type SkipChecklistInstanceItemFormInput,
  type SkipChecklistInstanceItemFormValues,
} from "./skip-checklist-instance-item-form-schema.js"
import type { SkipChecklistInstanceItemFormCopy } from "./skip-checklist-instance-item-form-types.js"

export type SkipChecklistInstanceItemFormProps = {
  copy: SkipChecklistInstanceItemFormCopy
  defaultValues: SkipChecklistInstanceItemFormInput
  onSubmit: (values: SkipChecklistInstanceItemFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function SkipChecklistInstanceItemForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: SkipChecklistInstanceItemFormProps) {
  const form = useForm<
    SkipChecklistInstanceItemFormInput,
    unknown,
    SkipChecklistInstanceItemFormValues
  >({
    resolver: zodResolver(SkipChecklistInstanceItemFormSchema),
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
