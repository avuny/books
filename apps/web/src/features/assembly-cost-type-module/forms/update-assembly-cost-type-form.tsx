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
  createAssemblyCostTypeFormSchema,
  type AssemblyCostTypeFormInput,
  type AssemblyCostTypeFormValues,
} from "./assembly-cost-type-form-schema"
import type { AssemblyCostTypeFormCopy } from "./assembly-cost-type-form-types"

export type UpdateAssemblyCostTypeFormValues = AssemblyCostTypeFormValues

type UpdateAssemblyCostTypeFormProps = {
  copy: AssemblyCostTypeFormCopy
  /** Current values, already formatted (rate as the decimal the user edits). */
  initialValues: UpdateAssemblyCostTypeFormValues
  onSubmit: (values: UpdateAssemblyCostTypeFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function UpdateAssemblyCostTypeForm({
  copy,
  initialValues,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateAssemblyCostTypeFormProps) {
  const schema = useMemo(
    () => createAssemblyCostTypeFormSchema(copy.validation),
    [copy.validation]
  )

  const form = useForm<
    AssemblyCostTypeFormInput,
    unknown,
    UpdateAssemblyCostTypeFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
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
          name="name"
          copy={copy.name}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />

        <SelectField
          control={form.control}
          name="kind"
          copy={copy.kind}
          options={copy.kindOptions}
          disabled={isPending}
        />

        <SelectField
          control={form.control}
          name="expenseAccountId"
          copy={copy.expenseAccount}
          options={copy.expenseAccountOptions}
          disabled={isPending}
        />

        <InputField
          control={form.control}
          name="rate"
          copy={copy.rate}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          disabled={isPending}
        />

        <InputField
          control={form.control}
          name="unitLabel"
          copy={copy.unitLabel}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />

        <InputField
          control={form.control}
          name="notes"
          copy={copy.notes}
          type="text"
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
