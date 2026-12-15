import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  updateShiftFormSchema,
  type ShiftFormInput,
  type ShiftFormValues,
} from "./attendance-form-schema.js"
import type { ShiftFormCopy } from "./attendance-form-types.js"

export type ShiftFormProps = {
  copy: ShiftFormCopy
  defaultValues: ShiftFormInput
  onSubmit: (values: ShiftFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ShiftForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: ShiftFormProps) {
  const schema = useMemo(
    () => updateShiftFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<ShiftFormInput, unknown, ShiftFormValues>({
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
        <div className="grid gap-6 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="startTime"
            copy={copy.startTime}
            type="time"
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="endTime"
            copy={copy.endTime}
            type="time"
            disabled={isPending}
          />
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="breakMinutes"
            copy={copy.breakMinutes}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="graceMinutes"
            copy={copy.graceMinutes}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            disabled={isPending}
          />
        </div>
        <SelectField
          control={form.control}
          name="crossesMidnight"
          copy={copy.crossesMidnight}
          options={copy.crossesMidnight.options}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="weeklyOffDays"
          copy={copy.weeklyOffDays}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={isPending}
        />
        {copy.status ? (
          <SelectField
            control={form.control}
            name="status"
            copy={copy.status}
            options={copy.status.options}
            disabled={isPending}
          />
        ) : null}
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
