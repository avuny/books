import { zodResolver } from "@hookform/resolvers/zod"
import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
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
      title={copy.title}
      description={copy.description}
      errorMessage={serverError}
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="space-y-6"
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
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              {copy.cancelLabel}
            </Button>
          ) : null}
          <SubmitButton
            loading={isSubmitting}
            label={copy.submitLabel}
            loadingLabel={copy.submittingLabel}
          />
        </div>
      </form>
    </FormShell>
  )
}
