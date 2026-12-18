import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  createAdjustLeaveBalanceFormSchema,
  type AdjustLeaveBalanceFormInput,
  type AdjustLeaveBalanceFormValues,
} from "./adjust-leave-balance-form-schema.js"
import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { LeaveFormValidationStrings } from "./leave-form-validation.js"

export type AdjustLeaveBalanceFormCopy = {
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: LeaveFormValidationStrings
  title: string
  description: string
  halfUnits: FieldCopy
  halfUnitsHint: string
  reason: FieldCopy
  effectiveDate: FieldCopy
  submitLabel: string
  submittingLabel: string
}

export type AdjustLeaveBalanceFormProps = {
  copy: AdjustLeaveBalanceFormCopy
  defaultValues: AdjustLeaveBalanceFormInput
  onSubmit: (values: AdjustLeaveBalanceFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function AdjustLeaveBalanceForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: AdjustLeaveBalanceFormProps) {
  const schema = useMemo(
    () => createAdjustLeaveBalanceFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    AdjustLeaveBalanceFormInput,
    unknown,
    AdjustLeaveBalanceFormValues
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
          name="halfUnitsText"
          copy={copy.halfUnits}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <p className="text-sm text-muted-foreground">{copy.halfUnitsHint}</p>
        <InputField
          control={form.control}
          name="reason"
          copy={copy.reason}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="effectiveDate"
          copy={copy.effectiveDate}
          type="date"
          autoComplete="off"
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
