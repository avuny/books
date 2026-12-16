import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  DatePickerField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  holidayFormSchema,
  type HolidayFormInput,
  type HolidayFormValues,
} from "./attendance-form-schema.js"
import type { HolidayFormCopy } from "./attendance-form-types.js"

export type HolidayFormProps = {
  copy: HolidayFormCopy
  defaultValues: HolidayFormInput
  calendarSource: AsyncOptionsSource
  calendarCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected calendar, so its name shows before the list loads. */
  calendarInitialOption?: ComboboxOption | null
  /** Update forms: the calendar cannot change, so the picker is locked. */
  calendarDisabled?: boolean
  onSubmit: (values: HolidayFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function HolidayForm({
  copy,
  defaultValues,
  calendarSource,
  calendarCombobox,
  calendarInitialOption,
  calendarDisabled = false,
  onSubmit,
  isPending,
  errorMessage,
}: HolidayFormProps) {
  const schema = useMemo(
    () => holidayFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<HolidayFormInput, unknown, HolidayFormValues>({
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
        <AsyncComboboxField
          control={form.control}
          name="calendarId"
          copy={copy.calendar}
          comboboxCopy={calendarCombobox}
          source={calendarSource}
          initialOption={calendarInitialOption}
          disabled={isPending || calendarDisabled}
          placeholder={copy.calendar.placeholder}
        />
        <DatePickerField
          control={form.control}
          name="date"
          copy={copy.date}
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
        <SelectField
          control={form.control}
          name="paid"
          copy={copy.paid}
          options={copy.paid.options}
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
