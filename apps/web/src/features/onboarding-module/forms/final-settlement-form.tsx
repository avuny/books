import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SubmitButton,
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
  onSubmit,
  isPending,
  errorMessage,
}: FinalSettlementFormProps) {
  const form = useForm<FinalSettlementFormInput, unknown, FinalSettlementFormValues>({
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
        <InputField
          control={form.control}
          name="employeeId"
          copy={copy.employee}
          disabled={isPending}
        />
        <SubmitButton loading={isPending} label={copy.submit} loadingLabel={copy.submitting} />
      </form>
    </FormShell>
  )
}
