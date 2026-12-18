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
  updateGradeFormSchema,
  type GradeFormInput,
  type GradeFormValues,
} from "./org-structure-form-schema.js"
import type { GradeFormCopy } from "./org-structure-form-types.js"

export type GradeFormProps = {
  copy: GradeFormCopy
  defaultValues: GradeFormInput
  onSubmit: (values: GradeFormValues) => void
  isPending: boolean
  /**
   * The caller lacks `read_sensitive:hr-grade`: the salary-band fields
   * are locked (lock label, disabled) and the container strips them from
   * the submitted payload so a masked band is never cleared by an edit.
   */
  sensitiveLocked: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function GradeForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  sensitiveLocked,
  errorMessage,
}: GradeFormProps) {
  const schema = useMemo(
    () => updateGradeFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<GradeFormInput, unknown, GradeFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  })

  const salaryBandMinCopy = sensitiveLocked
    ? { ...copy.salaryBandMin, placeholder: copy.maskedLabel }
    : copy.salaryBandMin
  const salaryBandMaxCopy = sensitiveLocked
    ? { ...copy.salaryBandMax, placeholder: copy.maskedLabel }
    : copy.salaryBandMax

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
          name="name"
          copy={copy.name}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="rank"
          copy={copy.rank}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="salaryBandMin"
          copy={salaryBandMinCopy}
          type="text"
          autoComplete="off"
          disabled={isPending || sensitiveLocked}
        />
        <InputField
          control={form.control}
          name="salaryBandMax"
          copy={salaryBandMaxCopy}
          type="text"
          autoComplete="off"
          disabled={isPending || sensitiveLocked}
        />
        <p className="text-sm text-muted-foreground">{copy.salaryNote}</p>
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
