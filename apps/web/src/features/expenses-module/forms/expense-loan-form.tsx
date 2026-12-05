import { zodResolver } from "@hookform/resolvers/zod"
import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"
import { useForm } from "react-hook-form"

import {
  expenseLoanFormSchema,
  type ExpenseLoanFormValues,
} from "./expense-loan-form-schema.js"
import type { ExpenseLoanFormCopy } from "./expense-loan-form-types.js"

export interface ExpenseLoanFormProps {
  copy: ExpenseLoanFormCopy
  defaultValues: ExpenseLoanFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: ExpenseLoanFormValues) => void
  onCancel?: () => void
}

export function ExpenseLoanForm({
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
}: ExpenseLoanFormProps) {
  const form = useForm<ExpenseLoanFormValues>({
    resolver: zodResolver(expenseLoanFormSchema),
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
          name="principal"
          copy={copy.principal}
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
      <div className="grid gap-4 sm:grid-cols-2">
        <InputField
          control={control}
          name="installmentCount"
          copy={copy.installmentCount}
          inputMode="numeric"
        />
        <InputField
          control={control}
          name="firstDueDate"
          copy={copy.firstDueDate}
          type="date"
        />
      </div>
    </FormShell>
  )
}
