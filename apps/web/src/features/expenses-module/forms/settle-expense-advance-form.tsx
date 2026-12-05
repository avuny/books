import { zodResolver } from "@hookform/resolvers/zod"
import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { useForm } from "react-hook-form"

import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { useExpenseCategoryOptions } from "../expenses-api.js"
import {
  settleExpenseAdvanceFormSchema,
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
    resolver: zodResolver(settleExpenseAdvanceFormSchema),
    defaultValues,
    mode: "onSubmit",
  })
  const { control, handleSubmit } = form
  const comboboxCopy = useAsyncComboboxCopy()
  const categorySource = useExpenseCategoryOptions(orgId)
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
    </FormShell>
  )
}
