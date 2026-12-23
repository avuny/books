import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  AsyncComboboxField,
  FormShell,
  InputField,
  LineItems,
  SubmitButton,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { useForm, useWatch } from "react-hook-form"

import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { useEmployeeOptionsSource } from "@/features/lib/options/use-employee-options-source"
import { useExpenseCategoryOptions } from "../expenses-api.js"
import {
  currencyDigits,
  formatMinorAmount,
  sumMinorUnits,
  toMinorUnits,
} from "../lib/index.js"
import {
  blankExpenseClaimLine,
  createExpenseClaimFormSchema,
  type ExpenseClaimFormValues,
} from "./expense-claim-form-schema.js"
import type { ExpenseClaimFormCopy } from "./expense-claim-form-types.js"

export interface ExpenseClaimFormProps {
  orgId: string
  /** Edit forms: the already-selected employee, so its name shows before the list loads. */
  employeeInitialOption?: ComboboxOption | null
  copy: ExpenseClaimFormCopy
  defaultValues: ExpenseClaimFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: ExpenseClaimFormValues) => void
  onCancel?: () => void
}

export function ExpenseClaimForm({
  orgId,
  employeeInitialOption,
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
}: ExpenseClaimFormProps) {
  const form = useForm<ExpenseClaimFormValues>({
    resolver: zodResolver(
      useMemo(
        () => createExpenseClaimFormSchema(copy.validation),
        [copy.validation]
      )
    ),
    defaultValues,
    mode: "onSubmit",
  })
  const { control, handleSubmit } = form
  const comboboxCopy = useAsyncComboboxCopy()
  const categorySource = useExpenseCategoryOptions(orgId)
  const employeeSource = useEmployeeOptionsSource(orgId)

  const currency = useWatch({ control, name: "currency" })
  const lines = useWatch({ control, name: "lines" })
  const digits = currencyDigits(currency || "USD")
  const totalMinor = sumMinorUnits(
    (lines ?? []).map(
      (line) => toMinorUnits(line.amount?.trim() ?? "", digits) ?? "0"
    )
  )

  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={serverError}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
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
          <InputField
            control={control}
            name="currency"
            copy={copy.currency}
            autoComplete="off"
          />
        </div>

        <LineItems
          control={control}
          name="lines"
          blankLine={blankExpenseClaimLine()}
          itemFieldName="categoryId"
          copy={{
            title: copy.lines.title,
            addLine: copy.lines.addLine,
            removeLine: copy.lines.removeLine,
            noLines: copy.lines.noLines,
            item: copy.line.category,
          }}
          itemSource={categorySource}
          itemComboboxCopy={comboboxCopy}
          disabled={isSubmitting}
          renderFields={({ index, disabled }) => (
            <>
              <div className="sm:col-span-3">
                <InputField
                  control={control}
                  name={`lines.${index}.expenseDate`}
                  copy={copy.line.expenseDate}
                  type="date"
                  disabled={disabled}
                />
              </div>
              <div className="sm:col-span-5">
                <InputField
                  control={control}
                  name={`lines.${index}.description`}
                  copy={copy.line.description}
                  disabled={disabled}
                />
              </div>
              <div className="sm:col-span-4">
                <InputField
                  control={control}
                  name={`lines.${index}.amount`}
                  copy={copy.line.amount}
                  inputMode="decimal"
                  disabled={disabled}
                />
              </div>
            </>
          )}
        />

        <p className="text-sm font-medium text-foreground" aria-live="polite">
          {copy.lines.total}: {formatMinorAmount(totalMinor, currency || "USD")}
        </p>

        <InputField control={control} name="note" copy={copy.note} />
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
