import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"

import {
  FinalSettlementFormSchema,
  type FinalSettlementFormInput,
  type FinalSettlementFormValues,
} from "./final-settlement-form-schema.js"
import type { FinalSettlementFormCopy } from "./final-settlement-form-types.js"

export type FinalSettlementFormProps = {
  copy: FinalSettlementFormCopy
  defaultValues: FinalSettlementFormInput
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  onSubmit: (values: FinalSettlementFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Lines are proposals added after the settlement exists (D-ONB-1).
export function FinalSettlementForm({
  copy,
  defaultValues,
  employeeSource,
  employeeCombobox,
  onSubmit,
  isPending,
  errorMessage,
}: FinalSettlementFormProps) {
  const form = useForm<
    FinalSettlementFormInput,
    unknown,
    FinalSettlementFormValues
  >({
    resolver: zodResolver(FinalSettlementFormSchema),
    defaultValues,
  })

  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={errorMessage}
    >
      <form
        onSubmit={form.handleSubmit((values) => onSubmit(values))}
        noValidate
        className="space-y-6"
      >
        <AsyncComboboxField
          control={form.control}
          name="employeeId"
          copy={copy.employee}
          comboboxCopy={employeeCombobox}
          source={employeeSource}
          disabled={isPending}
          placeholder={copy.employee.placeholder}
        />
        <SubmitButton
          loading={isPending}
          label={copy.submit}
          loadingLabel={copy.submitting}
        />
      </form>
    </FormShell>
  )
}
