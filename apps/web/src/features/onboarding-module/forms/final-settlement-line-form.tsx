import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { Controller, useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  createFinalSettlementLineFormSchema,
  createUpdateFinalSettlementLineFormSchema,
  type FinalSettlementLineFormInput,
  type FinalSettlementLineFormValues,
  type UpdateFinalSettlementLineFormInput,
  type UpdateFinalSettlementLineFormValues,
} from "./final-settlement-line-form-schema.js"
import type {
  FinalSettlementLineFormCopy,
  UpdateFinalSettlementLineFormCopy,
} from "./final-settlement-line-form-types.js"

export type FinalSettlementLineFormProps = {
  copy: FinalSettlementLineFormCopy
  defaultValues: FinalSettlementLineFormInput
  onSubmit: (values: FinalSettlementLineFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Lines are proposals (D-ONB-1): a leave line proposes the unused
// balance in days and its money value is reviewer-entered, never
// auto-valued (D-ONB-3).
// #2046 boundary, `sourceId`: the field is polymorphic with `sourceType`
// (LEAVE_TYPE | LOAN | ADVANCE | MANUAL). Only LEAVE_TYPE has an options
// endpoint in the web client (`useLeaveTypeOptions`, leave module); loans
// and advances have none (the expenses module exposes employee and
// expense-category options only), and MANUAL has no source row at all. A
// per-type picker therefore cannot be honest yet, so the field stays text
// and the boundary is named here rather than half-wired for one type.
export function FinalSettlementLineForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: FinalSettlementLineFormProps) {
  const schema = useMemo(
    () => createFinalSettlementLineFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    FinalSettlementLineFormInput,
    unknown,
    FinalSettlementLineFormValues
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
        <SelectField
          control={form.control}
          name="kind"
          copy={copy.kind}
          options={copy.kindOptions}
          disabled={isPending}
        />
        <SelectField
          control={form.control}
          name="sourceType"
          copy={copy.sourceType}
          options={copy.sourceTypeOptions}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="sourceId"
          copy={copy.sourceId}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="label"
          copy={copy.label}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="amountMinor"
          copy={copy.amountMinor}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="balanceHalfUnits"
          type="number"
          copy={copy.balanceHalfUnits}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="isPayable"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={field.value ?? false}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              {copy.isPayable.label}
            </label>
          )}
        />
        <InputField
          control={form.control}
          name="note"
          copy={copy.note}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="sortOrder"
          type="number"
          copy={copy.sortOrder}
          disabled={isPending}
        />
        <SubmitButton
          loading={isPending}
          label={copy.submit}
          loadingLabel={copy.submitting}
        />
      </form>
    </FormShell>
  )
}

export type UpdateFinalSettlementLineFormProps = {
  copy: UpdateFinalSettlementLineFormCopy
  defaultValues: UpdateFinalSettlementLineFormInput
  onSubmit: (values: UpdateFinalSettlementLineFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Kind and source never change after creation.
export function UpdateFinalSettlementLineForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateFinalSettlementLineFormProps) {
  const updateSchema = useMemo(
    () => createUpdateFinalSettlementLineFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    UpdateFinalSettlementLineFormInput,
    unknown,
    UpdateFinalSettlementLineFormValues
  >({
    resolver: zodResolver(updateSchema),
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
          name="label"
          copy={copy.label}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="amountMinor"
          copy={copy.amountMinor}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="balanceHalfUnits"
          type="number"
          copy={copy.balanceHalfUnits}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="isPayable"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={field.value ?? false}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              {copy.isPayable.label}
            </label>
          )}
        />
        <InputField
          control={form.control}
          name="note"
          copy={copy.note}
          disabled={isPending}
        />
        <SubmitButton
          loading={isPending}
          label={copy.submit}
          loadingLabel={copy.submitting}
        />
      </form>
    </FormShell>
  )
}
