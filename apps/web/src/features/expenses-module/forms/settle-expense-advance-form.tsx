import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { useForm } from "react-hook-form"

import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { useExpenseCategoryOptions } from "../expenses-api.js"
import {
  createSettleExpenseAdvanceFormSchema,
  type SettleExpenseAdvanceFormValues,
} from "./settle-expense-advance-form-schema.js"
import type { SettleExpenseAdvanceFormCopy } from "./settle-expense-advance-form-types.js"

export interface SettleExpenseAdvanceFormProps {
  orgId: string
  copy: SettleExpenseAdvanceFormCopy
  defaultValues: SettleExpenseAdvanceFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: SettleExpenseAdvanceFormValues) => void
  onCancel?: () => void
}

export function SettleExpenseAdvanceForm({
  orgId,
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
}: SettleExpenseAdvanceFormProps) {
  const form = useForm<SettleExpenseAdvanceFormValues>({
    resolver: zodResolver(
      useMemo(
        () => createSettleExpenseAdvanceFormSchema(copy.validation),
        [copy.validation]
      )
    ),
    defaultValues,
    mode: "onSubmit",
  })
  const { control, handleSubmit } = form
  const comboboxCopy = useAsyncComboboxCopy()
  const categorySource = useExpenseCategoryOptions(orgId)
  return (
    <FormShell
      title={copy.title}
      description={copy.formDescription}
      errorMessage={serverError}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            control={control}
            name="amount"
            copy={copy.amount}
            inputMode="decimal"
          />
          <InputField
            control={control}
            name="expenseDate"
            copy={copy.expenseDate}
            type="date"
          />
        </div>
        <AsyncComboboxField
          control={control}
          name="categoryId"
          copy={copy.categoryId}
          comboboxCopy={comboboxCopy}
          source={categorySource}
          placeholder={copy.categoryId.placeholder}
          disabled={isSubmitting}
        />
        <InputField
          control={control}
          name="description"
          copy={copy.description}
        />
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
