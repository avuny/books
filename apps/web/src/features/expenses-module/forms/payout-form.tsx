import { zodResolver } from "@hookform/resolvers/zod"
import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { useForm } from "react-hook-form"

import {
  payoutFormSchema,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import type { PayoutFormCopy } from "./payout-form-types.js"

export interface PayoutFormProps {
  copy: PayoutFormCopy
  defaultValues: PayoutFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: PayoutFormValues) => void
  onCancel?: () => void
}

export function PayoutForm({
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
}: PayoutFormProps) {
  const form = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutFormSchema),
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
        name="method"
        copy={copy.method}
        options={[
          { value: "CASH", label: copy.cashOption },
          { value: "BANK", label: copy.bankOption },
        ]}
      />
      <InputField
        control={control}
        name="paymentAccountId"
        copy={copy.paymentAccountId}
        autoComplete="off"
      />
    </FormShell>
  )
}
