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
  CreateSelfServiceLeaveRequestFormSchema,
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
  const form = useForm<
    SelfServiceLeaveRequestFormInput,
    unknown,
    SelfServiceLeaveRequestFormValues
  >({
    resolver: zodResolver(CreateSelfServiceLeaveRequestFormSchema),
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
          name="leaveTypeId"
          copy={copy.leaveType}
          comboboxCopy={leaveTypeCombobox}
          source={leaveTypeSource}
          initialOption={leaveTypeInitialOption}
          disabled={isPending}
          placeholder={copy.leaveType.placeholder}
        />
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
        <InputField
          control={form.control}
          name="reason"
          copy={copy.reason}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />

        <div className="flex flex-col gap-2">
          <SubmitButton
            className="w-full"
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
