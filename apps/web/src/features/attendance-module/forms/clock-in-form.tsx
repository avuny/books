import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  DatePickerField,
  FormShell,
  InputField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  clockInFormSchema,
  type ClockInFormInput,
  type ClockInFormValues,
} from "./attendance-form-schema.js"
import type { ClockInFormCopy } from "./attendance-form-types.js"

export type ClockInFormProps = {
  copy: ClockInFormCopy
  defaultValues: ClockInFormInput
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  /** The already-selected employee, so their name shows before the list loads. */
  employeeInitialOption?: ComboboxOption | null
  onSubmit: (values: ClockInFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ClockInForm({
  copy,
  defaultValues,
  employeeSource,
  employeeCombobox,
  employeeInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: ClockInFormProps) {
  const schema = useMemo(
    () => clockInFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<ClockInFormInput, unknown, ClockInFormValues>({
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
          name="employeeId"
          copy={copy.employee}
          comboboxCopy={employeeCombobox}
          source={employeeSource}
          initialOption={employeeInitialOption}
          disabled={isPending}
          placeholder={copy.employee.placeholder}
        />
        <div className="grid gap-6 sm:grid-cols-2">
          <DatePickerField
            control={form.control}
            name="workDate"
            copy={copy.workDate}
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="checkInAt"
            copy={copy.checkInAt}
            type="time"
            autoFocus
            disabled={isPending}
          />
        </div>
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
