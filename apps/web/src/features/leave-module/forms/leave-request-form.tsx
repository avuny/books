import { useEffect, useMemo } from "react"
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
  createLeaveRequestFormSchema,
  type LeaveRequestFormInput,
  type LeaveRequestFormValues,
} from "./leave-request-form-schema.js"
import type {
  LeaveBalanceDisplay,
  LeaveDayCountDisplay,
  LeaveRequestFormCopy,
} from "./leave-request-form-types.js"

export type LeaveRequestFormProps = {
  copy: LeaveRequestFormCopy
  defaultValues: LeaveRequestFormInput
  leaveTypeSource: AsyncOptionsSource
  leaveTypeCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected leave type, so its name shows before the list loads. */
  leaveTypeInitialOption?: ComboboxOption | null
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected employee, so its name shows before the list loads. */
  employeeInitialOption?: ComboboxOption | null
  onSubmit: (values: LeaveRequestFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
  /** Live day count from the server preview (SPEC §7). */
  dayCount: LeaveDayCountDisplay
  /** Live available balance for the selected type (SPEC §7). */
  availableBalance: LeaveBalanceDisplay
  /** True when the counted days are more than the available balance. */
  insufficientBalance: boolean
  /**
   * Draft values as the user types, so the container can run the live
   * day-count preview and balance lookup. The form itself never calls
   * the API.
   */
  onDraftChange?: (values: LeaveRequestFormValues) => void
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function LeaveRequestForm({
  copy,
  defaultValues,
  leaveTypeSource,
  leaveTypeCombobox,
  leaveTypeInitialOption,
  employeeSource,
  employeeCombobox,
  employeeInitialOption,
  onSubmit,
  isPending,
  errorMessage,
  dayCount,
  availableBalance,
  insufficientBalance,
  onDraftChange,
}: LeaveRequestFormProps) {
  const schema = useMemo(
    () => createLeaveRequestFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<LeaveRequestFormInput, unknown, LeaveRequestFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  })

  useEffect(() => {
    if (!onDraftChange) return
    const subscription = form.watch((values) => {
      onDraftChange(values as LeaveRequestFormValues)
    })
    return () => subscription.unsubscribe()
  }, [form, onDraftChange])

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
        <AsyncComboboxField
          control={form.control}
          name="employeeId"
          copy={copy.employeeId}
          comboboxCopy={employeeCombobox}
          source={employeeSource}
          initialOption={employeeInitialOption}
          disabled={isPending}
          placeholder={copy.employeeId.placeholder}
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

        <div className="space-y-1 rounded-md border border-border bg-card px-4 py-3">
          <p className="text-sm text-foreground" aria-live="polite">
            {dayCount.status === "idle" ? null : dayCount.text}
          </p>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {availableBalance.text}
          </p>
          {insufficientBalance ? (
            <p role="alert" className="text-sm text-destructive">
              {copy.insufficientBalance}
            </p>
          ) : null}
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
