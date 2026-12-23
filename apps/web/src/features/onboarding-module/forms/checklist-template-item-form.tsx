import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  ChecklistTemplateItemFormSchema,
  type ChecklistTemplateItemFormInput,
  type ChecklistTemplateItemFormValues,
} from "./checklist-template-item-form-schema.js"
import type { ChecklistTemplateItemFormCopy } from "./checklist-template-item-form-types.js"

export type ChecklistTemplateItemFormProps = {
  copy: ChecklistTemplateItemFormCopy
  defaultValues: ChecklistTemplateItemFormInput
  onSubmit: (values: ChecklistTemplateItemFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ChecklistTemplateItemForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: ChecklistTemplateItemFormProps) {
  const form = useForm<
    ChecklistTemplateItemFormInput,
    unknown,
    ChecklistTemplateItemFormValues
  >({
    resolver: zodResolver(ChecklistTemplateItemFormSchema),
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
          name="titleEn"
          copy={copy.titleEn}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="titleAr"
          copy={copy.titleAr}
          disabled={isPending}
        />
        <SelectField
          control={form.control}
          name="ownerRole"
          copy={copy.ownerRole}
          options={copy.ownerRoleOptions}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="dueOffsetDays"
          type="number"
          copy={copy.dueOffsetDays}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="sortOrder"
          type="number"
          copy={copy.sortOrder}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="isRequired"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={field.value ?? false}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              {copy.isRequired.label}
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
