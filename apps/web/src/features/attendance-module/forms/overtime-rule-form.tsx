import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  DatePickerField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  updateOvertimeRuleFormSchema,
  type OvertimeRuleFormInput,
  type OvertimeRuleFormValues,
} from "./attendance-form-schema.js"
import type { OvertimeRuleFormCopy } from "./attendance-form-types.js"

export type OvertimeRuleFormProps = {
  copy: OvertimeRuleFormCopy
  defaultValues: OvertimeRuleFormInput
  onSubmit: (values: OvertimeRuleFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function OvertimeRuleForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: OvertimeRuleFormProps) {
  const schema = useMemo(
    () => updateOvertimeRuleFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<OvertimeRuleFormInput, unknown, OvertimeRuleFormValues>({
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
          name="dayType"
          copy={copy.dayType}
          options={copy.dayType.options}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="multiplier"
          copy={copy.multiplier}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <div className="grid gap-6 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="dailyCapMinutes"
            copy={copy.dailyCapMinutes}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="monthlyCapMinutes"
            copy={copy.monthlyCapMinutes}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            disabled={isPending}
          />
        </div>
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
