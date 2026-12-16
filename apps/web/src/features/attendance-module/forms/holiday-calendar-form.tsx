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
  updateHolidayCalendarFormSchema,
  type HolidayCalendarFormInput,
  type HolidayCalendarFormValues,
} from "./attendance-form-schema.js"
import type { HolidayCalendarFormCopy } from "./attendance-form-types.js"

export type HolidayCalendarFormProps = {
  copy: HolidayCalendarFormCopy
  defaultValues: HolidayCalendarFormInput
  branchSource: AsyncOptionsSource
  branchCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected branch, so its name shows before the list loads. */
  branchInitialOption?: ComboboxOption | null
  onSubmit: (values: HolidayCalendarFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function HolidayCalendarForm({
  copy,
  defaultValues,
  branchSource,
  branchCombobox,
  branchInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: HolidayCalendarFormProps) {
  const schema = useMemo(
    () => updateHolidayCalendarFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    HolidayCalendarFormInput,
    unknown,
    HolidayCalendarFormValues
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
          name="branchId"
          copy={copy.branch}
          comboboxCopy={branchCombobox}
          source={branchSource}
          initialOption={branchInitialOption}
          disabled={isPending}
          placeholder={copy.branch.placeholder}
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
