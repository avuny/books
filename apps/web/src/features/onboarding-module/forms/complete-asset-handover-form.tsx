import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  CompleteAssetHandoverFormSchema,
  type CompleteAssetHandoverFormInput,
  type CompleteAssetHandoverFormValues,
} from "./complete-asset-handover-form-schema.js"
import type { CompleteAssetHandoverFormCopy } from "./complete-asset-handover-form-types.js"

export type CompleteAssetHandoverFormProps = {
  copy: CompleteAssetHandoverFormCopy
  defaultValues: CompleteAssetHandoverFormInput
  onSubmit: (values: CompleteAssetHandoverFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CompleteAssetHandoverForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: CompleteAssetHandoverFormProps) {
  const form = useForm<
    CompleteAssetHandoverFormInput,
    unknown,
    CompleteAssetHandoverFormValues
  >({
    resolver: zodResolver(CompleteAssetHandoverFormSchema),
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
