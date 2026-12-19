import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { Controller, useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  createChecklistTemplateFormSchema,
  type ChecklistTemplateFormInput,
  type ChecklistTemplateFormValues,
} from "./checklist-template-form-schema.js"
import type { ChecklistTemplateFormCopy } from "./checklist-template-form-types.js"

export type ChecklistTemplateFormProps = {
  copy: ChecklistTemplateFormCopy
  defaultValues: ChecklistTemplateFormInput
  onSubmit: (values: ChecklistTemplateFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ChecklistTemplateForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: ChecklistTemplateFormProps) {
  const schema = useMemo(
    () => createChecklistTemplateFormSchema(copy.validation),
    [copy.validation]
  )

  const form = useForm<
    ChecklistTemplateFormInput,
    unknown,
    ChecklistTemplateFormValues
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
          name="type"
          copy={copy.type}
          options={copy.typeOptions}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="nameEn"
          copy={copy.nameEn}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="nameAr"
          copy={copy.nameAr}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="descriptionEn"
          copy={copy.descriptionEn}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="descriptionAr"
          copy={copy.descriptionAr}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={field.value ?? false}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              {copy.isActive.label}
            </label>
          )}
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
