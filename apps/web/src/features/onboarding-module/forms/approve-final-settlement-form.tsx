import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  ApproveFinalSettlementFormSchema,
  type ApproveFinalSettlementFormInput,
  type ApproveFinalSettlementFormValues,
} from "./approve-final-settlement-form-schema.js"
import type { ApproveFinalSettlementFormCopy } from "./approve-final-settlement-form-types.js"

export type ApproveFinalSettlementFormProps = {
  copy: ApproveFinalSettlementFormCopy
  defaultValues: ApproveFinalSettlementFormInput
  onSubmit: (values: ApproveFinalSettlementFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// The creator cannot approve (H12); an approval note is required when
// an unrecovered balance remains (R3) — both enforced by the server.
export function ApproveFinalSettlementForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: ApproveFinalSettlementFormProps) {
  const form = useForm<
    ApproveFinalSettlementFormInput,
    unknown,
    ApproveFinalSettlementFormValues
  >({
    resolver: zodResolver(ApproveFinalSettlementFormSchema),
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
          name="approvalNote"
          copy={copy.approvalNote}
          disabled={isPending}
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
