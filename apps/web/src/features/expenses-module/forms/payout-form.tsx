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
  createPayoutFormSchema,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import type { PayoutFormCopy } from "./payout-form-types.js"

// #2046 boundary, `paymentAccountId`: a payout is settled into a ledger
// account marked as a payment account (the server validates it through the
// payment-account port, F1 #669), but the web client has no
// `payment-accounts-options` endpoint and no accounting/treasury feature
// module to host a picker, so the id is typed here and the boundary is
// named rather than guessed at. When that endpoint exists this becomes an
// AsyncComboboxField fed by it.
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
    resolver: zodResolver(
      useMemo(() => createPayoutFormSchema(copy.validation), [copy.validation]),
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
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="space-y-6"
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
