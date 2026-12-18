import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  updatePositionFormSchema,
  type PositionFormInput,
  type PositionFormValues,
} from "./org-structure-form-schema.js"
import type { PositionFormCopy } from "./org-structure-form-types.js"

export type PositionFormProps = {
  copy: PositionFormCopy
  defaultValues: PositionFormInput
  departmentSource: AsyncOptionsSource
  departmentCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected department. */
  departmentInitialOption?: ComboboxOption | null
  gradeSource: AsyncOptionsSource
  gradeCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected grade. */
  gradeInitialOption?: ComboboxOption | null
  onSubmit: (values: PositionFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function PositionForm({
  copy,
  defaultValues,
  departmentSource,
  departmentCombobox,
  departmentInitialOption,
  gradeSource,
  gradeCombobox,
  gradeInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: PositionFormProps) {
  const schema = useMemo(
    () => updatePositionFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<PositionFormInput, unknown, PositionFormValues>({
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
          name="code"
          copy={copy.code}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="titleEn"
          copy={copy.titleEn}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="titleAr"
          copy={copy.titleAr}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <AsyncComboboxField
          control={form.control}
          name="departmentId"
          copy={copy.department}
          comboboxCopy={departmentCombobox}
          source={departmentSource}
          initialOption={departmentInitialOption}
          disabled={isPending}
          placeholder={copy.department.placeholder}
        />
        <AsyncComboboxField
          control={form.control}
          name="gradeId"
          copy={copy.grade}
          comboboxCopy={gradeCombobox}
          source={gradeSource}
          initialOption={gradeInitialOption}
          disabled={isPending}
          placeholder={copy.grade.placeholder}
        />
        <InputField
          control={form.control}
          name="headcountPlanned"
          copy={copy.headcountPlanned}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        {copy.status ? (
          <SelectField
            control={form.control}
            name="status"
            copy={copy.status}
            options={copy.status.options}
            disabled={isPending}
          />
        ) : null}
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
