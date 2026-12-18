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
  updateDepartmentFormSchema,
  type DepartmentFormInput,
  type DepartmentFormValues,
} from "./org-structure-form-schema.js"
import type { DepartmentFormCopy } from "./org-structure-form-types.js"

export type DepartmentFormProps = {
  copy: DepartmentFormCopy
  defaultValues: DepartmentFormInput
  parentSource: AsyncOptionsSource
  parentCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected parent, so its name shows before the list loads. */
  parentInitialOption?: ComboboxOption | null
  headSource: AsyncOptionsSource
  headCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected head employee. */
  headInitialOption?: ComboboxOption | null
  onSubmit: (values: DepartmentFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function DepartmentForm({
  copy,
  defaultValues,
  parentSource,
  parentCombobox,
  parentInitialOption,
  headSource,
  headCombobox,
  headInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: DepartmentFormProps) {
  const schema = useMemo(
    () => updateDepartmentFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<DepartmentFormInput, unknown, DepartmentFormValues>({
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
          name="nameEn"
          copy={copy.nameEn}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="nameAr"
          copy={copy.nameAr}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <AsyncComboboxField
          control={form.control}
          name="parentId"
          copy={copy.parent}
          comboboxCopy={parentCombobox}
          source={parentSource}
          initialOption={parentInitialOption}
          disabled={isPending}
          placeholder={copy.parent.placeholder}
        />
        <AsyncComboboxField
          control={form.control}
          name="headEmployeeId"
          copy={copy.headEmployee}
          comboboxCopy={headCombobox}
          source={headSource}
          initialOption={headInitialOption}
          disabled={isPending}
          placeholder={copy.headEmployee.placeholder}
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
