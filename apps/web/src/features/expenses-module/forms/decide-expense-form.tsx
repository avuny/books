import { zodResolver } from "@hookform/resolvers/zod"
import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { useForm } from "react-hook-form"

import {
  decideExpenseFormSchema,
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
    resolver: zodResolver(decideExpenseFormSchema),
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
    </FormShell>
  )
}
