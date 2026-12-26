import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  AssetHandoverFormSchema,
  type AssetHandoverFormInput,
  type AssetHandoverFormValues,
} from "./asset-handover-form-schema.js"
import type { AssetHandoverFormCopy } from "./asset-handover-form-types.js"

export type AssetHandoverFormProps = {
  copy: AssetHandoverFormCopy
  defaultValues: AssetHandoverFormInput
  onSubmit: (values: AssetHandoverFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// The asset id is a soft reference until the extras module lands
// (D-ONB-12): there is no asset picker yet, so the id is entered here
// and resolved against hr_asset when it exists. Boundary named for #2046:
// `hr_asset` exists only as a table in the schema (packages/db/drizzle),
// with no server route and no `assets-options` endpoint in the web client,
// so there is nothing for an AsyncCombobox to page through yet. When the
// endpoint lands this field becomes an AsyncComboboxField and nothing else
// in the form changes.
export function AssetHandoverForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: AssetHandoverFormProps) {
  const form = useForm<
    AssetHandoverFormInput,
    unknown,
    AssetHandoverFormValues
  >({
    resolver: zodResolver(AssetHandoverFormSchema),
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
          name="assetId"
          copy={copy.asset}
          disabled={isPending}
        />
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
