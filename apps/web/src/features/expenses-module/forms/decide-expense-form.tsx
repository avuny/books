import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { useForm } from "react-hook-form"

import {
  createDecideExpenseFormSchema,
  type DecideExpenseFormValues,
} from "./decide-expense-form-schema.js"
import type { DecideExpenseFormCopy } from "./decide-expense-form-types.js"

export interface DecideExpenseFormProps {
  copy: DecideExpenseFormCopy
  defaultValues: DecideExpenseFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: DecideExpenseFormValues) => void
  onCancel?: () => void
}

export function DecideExpenseForm({
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
}: DecideExpenseFormProps) {
  const form = useForm<DecideExpenseFormValues>({
    resolver: zodResolver(
      useMemo(
        () => createDecideExpenseFormSchema(copy.validation),
        [copy.validation]
      )
    ),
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
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <SelectField
          control={control}
          name="decision"
          copy={copy.decision}
          options={[
            { value: "APPROVED", label: copy.approveOption },
            { value: "REJECTED", label: copy.rejectOption },
          ]}
        />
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
