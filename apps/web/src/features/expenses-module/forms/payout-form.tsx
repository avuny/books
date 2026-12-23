import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { useForm } from "react-hook-form"

import {
  createPayoutFormSchema,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import type { PayoutFormCopy } from "./payout-form-types.js"

// #2049, `paymentAccountId`: a payout is settled into a ledger account the
// organization marked as a payment account (the server resolves the id
// through the payment-account port, F1 #669). The accounting module now
// serves those as options, so the field is a picker when the caller passes
// a source and stays a typed id when it does not — the form itself still
// fetches nothing.
export interface PayoutFormProps {
  copy: PayoutFormCopy
  defaultValues: PayoutFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: PayoutFormValues) => void
  onCancel?: () => void
  /** The payment-account picker's source. Omitted, the field stays a typed id. */
  paymentAccountSource?: AsyncOptionsSource
  /** Strings for the picker's loading, empty and error states. */
  paymentAccountCombobox?: AsyncComboboxCopy
}

export function PayoutForm({
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
  paymentAccountSource,
  paymentAccountCombobox,
}: PayoutFormProps) {
  const form = useForm<PayoutFormValues>({
    resolver: zodResolver(
      useMemo(() => createPayoutFormSchema(copy.validation), [copy.validation])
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
          name="method"
          copy={copy.method}
          options={[
            { value: "CASH", label: copy.cashOption },
            { value: "BANK", label: copy.bankOption },
          ]}
        />
        {paymentAccountSource && paymentAccountCombobox ? (
          <AsyncComboboxField
            control={control}
            name="paymentAccountId"
            copy={copy.paymentAccountId}
            comboboxCopy={paymentAccountCombobox}
            source={paymentAccountSource}
            placeholder={copy.paymentAccountId.placeholder}
          />
        ) : (
          <InputField
            control={control}
            name="paymentAccountId"
            copy={copy.paymentAccountId}
            autoComplete="off"
          />
        )}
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
