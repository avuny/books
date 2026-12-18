import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  createLeaveTypeFormSchema,
  type LeaveTypeFormInput,
  type LeaveTypeFormValues,
} from "./leave-type-form-schema.js"
import type { LeaveTypeFormCopy } from "./leave-type-form-types.js"

export type LeaveTypeFormProps = {
  copy: LeaveTypeFormCopy
  defaultValues: LeaveTypeFormInput
  onSubmit: (values: LeaveTypeFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function LeaveTypeForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: LeaveTypeFormProps) {
  const schema = useMemo(
    () => createLeaveTypeFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<LeaveTypeFormInput, unknown, LeaveTypeFormValues>({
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
        <SelectField
          control={form.control}
          name="paid"
          copy={copy.paid}
          options={copy.paid.options}
          disabled={isPending}
        />
        <SelectField
          control={form.control}
          name="requiresAttachment"
          copy={copy.requiresAttachment}
          options={copy.requiresAttachment.options}
          disabled={isPending}
        />
        <SelectField
          control={form.control}
          name="carryOverMode"
          copy={copy.carryOverMode}
          options={copy.carryOverMode.options}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="maxConsecutiveDays"
          copy={copy.maxConsecutiveDays}
          type="text"
          inputMode="numeric"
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
