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
import { Button } from "@workspace/ui/components/button"

import {
  createSelfServiceLeaveRequestFormSchema,
  type SelfServiceLeaveRequestFormInput,
  type SelfServiceLeaveRequestFormValues,
} from "./self-service-leave-request-form-schema.js"
import type { SelfServiceLeaveRequestFormCopy } from "./self-service-leave-request-form-types.js"

export type SelfServiceLeaveRequestFormProps = {
  copy: SelfServiceLeaveRequestFormCopy
  defaultValues: SelfServiceLeaveRequestFormInput
  /** Leave-type picker, reused from the leave module (`useLeaveTypeOptions`). */
  leaveTypeSource: AsyncOptionsSource
  leaveTypeCombobox: AsyncComboboxCopy
  /** The already-selected leave type, so its name shows before the list loads. */
  leaveTypeInitialOption?: ComboboxOption | null
  onSubmit: (values: SelfServiceLeaveRequestFormValues) => void
  onCancel: () => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// No employeeId field: the /me endpoint derives the employee from the
// authenticated member link (R1).
export function SelfServiceLeaveRequestForm({
  copy,
  defaultValues,
  leaveTypeSource,
  leaveTypeCombobox,
  leaveTypeInitialOption,
  onSubmit,
  onCancel,
  isPending,
  errorMessage,
}: SelfServiceLeaveRequestFormProps) {
  const schema = useMemo(
    () => createSelfServiceLeaveRequestFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    SelfServiceLeaveRequestFormInput,
    unknown,
    SelfServiceLeaveRequestFormValues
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
      {/* Compact dialog form (#835, defect 4): the dialog caps at
          90dvh (648px at a 720px viewport), so the whole form — title
          to buttons — must fit without scrolling. Paired fields share
          a row on sm+ and the buttons sit side by side. */}
      <form
        onSubmit={form.handleSubmit((values) => onSubmit(values))}
        noValidate
        className="space-y-4"
      >
        <AsyncComboboxField
          control={form.control}
          name="leaveTypeId"
          copy={copy.leaveType}
          comboboxCopy={leaveTypeCombobox}
          source={leaveTypeSource}
          initialOption={leaveTypeInitialOption}
          disabled={isPending}
          placeholder={copy.leaveType.placeholder}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="startDate"
            copy={copy.startDate}
            type="date"
            autoComplete="off"
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="endDate"
            copy={copy.endDate}
            type="date"
            autoComplete="off"
            disabled={isPending}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={form.control}
            name="startHalfDay"
            copy={copy.startHalfDay}
            options={copy.startHalfDay.options}
            disabled={isPending}
          />
          <SelectField
            control={form.control}
            name="endHalfDay"
            copy={copy.endHalfDay}
            options={copy.endHalfDay.options}
            disabled={isPending}
          />
        </div>
        <InputField
          control={form.control}
          name="reason"
          copy={copy.reason}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />

        <div className="flex flex-row gap-2">
          <SubmitButton
            className="flex-1"
            loading={isPending}
            label={copy.submitLabel}
            loadingLabel={copy.submittingLabel}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={isPending}
          >
            {copy.cancelLabel}
          </Button>
        </div>
      </form>
    </FormShell>
  )
}
