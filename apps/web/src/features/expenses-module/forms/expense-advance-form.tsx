import { zodResolver } from "@hookform/resolvers/zod"
import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"
import { useForm } from "react-hook-form"

import {
  expenseAdvanceFormSchema,
  type ExpenseAdvanceFormValues,
} from "./expense-advance-form-schema.js"
import type { ExpenseAdvanceFormCopy } from "./expense-advance-form-types.js"

export interface ExpenseAdvanceFormProps {
  copy: ExpenseAdvanceFormCopy
  defaultValues: ExpenseAdvanceFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: ExpenseAdvanceFormValues) => void
  onCancel?: () => void
}

export function ExpenseAdvanceForm({
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
}: ExpenseAdvanceFormProps) {
  const form = useForm<ExpenseAdvanceFormValues>({
    resolver: zodResolver(expenseAdvanceFormSchema),
    defaultValues,
    mode: "onSubmit",
  })
  const { control, handleSubmit } = form
  return (
    <FormShell
      form={form}
      onSubmit={handleSubmit(onSubmit)}
      serverError={serverError}
      submitButton={
        <SubmitButton
          submitLabel={copy.submitLabel}
          submittingLabel={copy.submittingLabel}
          isSubmitting={isSubmitting}
        />
      }
      onCancel={onCancel}
    >
      <InputField
        control={control}
        name="employeeId"
        copy={copy.employeeId}
        autoComplete="off"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <InputField
          control={control}
          name="amount"
          copy={copy.amount}
          inputMode="decimal"
        />
        <InputField
          control={control}
          name="currency"
          copy={copy.currency}
          autoComplete="off"
        />
      </div>
      <InputField control={control} name="purpose" copy={copy.purpose} />
    </FormShell>
  )
}
