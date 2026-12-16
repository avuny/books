import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  DatePickerField,
  FormShell,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  shiftAssignmentFormSchema,
  type ShiftAssignmentFormInput,
  type ShiftAssignmentFormValues,
} from "./attendance-form-schema.js"
import type { ShiftAssignmentFormCopy } from "./attendance-form-types.js"

export type ShiftAssignmentFormProps = {
  copy: ShiftAssignmentFormCopy
  defaultValues: ShiftAssignmentFormInput
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected employee, so their name shows before the list loads. */
  employeeInitialOption?: ComboboxOption | null
  /** Update forms: the employee cannot change, so the picker is locked. */
  employeeDisabled?: boolean
  shiftSource: AsyncOptionsSource
  shiftCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected shift, so its name shows before the list loads. */
  shiftInitialOption?: ComboboxOption | null
  onSubmit: (values: ShiftAssignmentFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ShiftAssignmentForm({
  copy,
  defaultValues,
  employeeSource,
  employeeCombobox,
  employeeInitialOption,
  employeeDisabled = false,
  shiftSource,
  shiftCombobox,
  shiftInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: ShiftAssignmentFormProps) {
  const schema = useMemo(
    () => shiftAssignmentFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    ShiftAssignmentFormInput,
    unknown,
    ShiftAssignmentFormValues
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
        <AsyncComboboxField
          control={form.control}
          name="employeeId"
          copy={copy.employee}
          comboboxCopy={employeeCombobox}
          source={employeeSource}
          initialOption={employeeInitialOption}
          disabled={isPending || employeeDisabled}
          placeholder={copy.employee.placeholder}
        />
        <AsyncComboboxField
          control={form.control}
          name="shiftId"
          copy={copy.shift}
          comboboxCopy={shiftCombobox}
          source={shiftSource}
          initialOption={shiftInitialOption}
          disabled={isPending}
          placeholder={copy.shift.placeholder}
        />
        <div className="grid gap-6 sm:grid-cols-2">
          <DatePickerField
            control={form.control}
            name="effectiveFrom"
            copy={copy.effectiveFrom}
            disabled={isPending}
          />
          <DatePickerField
            control={form.control}
            name="effectiveTo"
            copy={copy.effectiveTo}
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
