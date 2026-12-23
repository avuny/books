import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SubmitButton,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { useForm } from "react-hook-form"

import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { useEmployeeOptionsSource } from "@/features/lib/options/use-employee-options-source"

import {
  createExpenseLoanFormSchema,
  type ExpenseLoanFormValues,
} from "./expense-loan-form-schema.js"
import type { ExpenseLoanFormCopy } from "./expense-loan-form-types.js"

export interface ExpenseLoanFormProps {
  orgId: string
  /** Edit forms: the already-selected employee, so its name shows before the list loads. */
  employeeInitialOption?: ComboboxOption | null
  copy: ExpenseLoanFormCopy
  defaultValues: ExpenseLoanFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: ExpenseLoanFormValues) => void
  onCancel?: () => void
}

export function ExpenseLoanForm({
  orgId,
  employeeInitialOption,
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
}: ExpenseLoanFormProps) {
  const form = useForm<ExpenseLoanFormValues>({
    resolver: zodResolver(
      useMemo(
        () => createExpenseLoanFormSchema(copy.validation),
        [copy.validation]
      )
    ),
    defaultValues,
    mode: "onSubmit",
  })
  const { control, handleSubmit } = form
  const comboboxCopy = useAsyncComboboxCopy()
  const employeeSource = useEmployeeOptionsSource(orgId)
  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={serverError}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <AsyncComboboxField
          control={control}
          name="employeeId"
          copy={copy.employeeId}
          comboboxCopy={comboboxCopy}
          source={employeeSource}
          initialOption={employeeInitialOption}
          disabled={isSubmitting}
          placeholder={copy.employeeId.placeholder}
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
