import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useMemo, useRef } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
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
import type { FinalSettlementLineSourceType } from "../types.js"

/**
 * The pickers a caller can supply for `sourceId`, keyed by the line's
 * `sourceType` (#2049). The form never fetches: an absent entry is the
 * honest "no options exist for this type" state, not a loading one.
 */
export type FinalSettlementLineSourceOptions = {
  comboboxCopy: AsyncComboboxCopy
  sources: Partial<Record<FinalSettlementLineSourceType, AsyncOptionsSource>>
}

export type FinalSettlementLineFormProps = {
  copy: FinalSettlementLineFormCopy
  defaultValues: FinalSettlementLineFormInput
  onSubmit: (values: FinalSettlementLineFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
  /** Per-`sourceType` pickers. Omitted, or absent for the current type, keeps the text field. */
  sourceOptions?: FinalSettlementLineSourceOptions
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Lines are proposals (D-ONB-1): a leave line proposes the unused
// balance in days and its money value is reviewer-entered, never
// auto-valued (D-ONB-3).
// #2049, `sourceId`: the field is polymorphic with `sourceType`
// (LEAVE_TYPE | LOAN | ADVANCE | MANUAL) and each type with a source row
// now has its own options endpoint — loans and advances through the
// expenses module (#2053), leave types through the leave module. The form
// still fetches nothing: the caller passes the sources it has, and a type
// with no source (MANUAL) or no supplied picker keeps the text field, with
// the boundary named here rather than half-wired.
export function FinalSettlementLineForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
  sourceOptions,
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

  const sourceType = useWatch({ control: form.control, name: "sourceType" })
  // `sourceType` is optional in the schema, so it is not a valid index on its own.
  const source = sourceType ? sourceOptions?.sources[sourceType] : undefined
  // A loan id is meaningless as an advance id, so switching the type drops
  // the one that was picked. Only a change clears it — a prefilled line keeps
  // its source on mount.
  const previousSourceType = useRef(sourceType)
  useEffect(() => {
    if (previousSourceType.current === sourceType) return
    previousSourceType.current = sourceType
    form.setValue("sourceId", "")
  }, [form, sourceType])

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
        {source && sourceOptions ? (
          <AsyncComboboxField
            control={form.control}
            name="sourceId"
            copy={copy.sourceId}
            comboboxCopy={sourceOptions.comboboxCopy}
            source={source}
            disabled={isPending}
            placeholder={copy.sourceId.placeholder}
          />
        ) : (
          <InputField
            control={form.control}
            name="sourceId"
            copy={copy.sourceId}
            disabled={isPending}
          />
        )}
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
