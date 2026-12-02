import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { TerminateEmployeeSchema } from "@avuny/contracts/employee"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import type { TerminateEmployeeInput } from "../types.js"
import type { TerminateEmployeeFormCopy } from "./terminate-employee-form-types.js"

export type TerminateEmployeeFormProps = {
  copy: TerminateEmployeeFormCopy
  onSubmit: (values: TerminateEmployeeInput) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function TerminateEmployeeForm({
  copy,
  onSubmit,
  isPending,
  errorMessage,
}: TerminateEmployeeFormProps) {
  const form = useForm<TerminateEmployeeInput>({
    resolver: zodResolver(TerminateEmployeeSchema),
    defaultValues: { reason: "" },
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
          name="reason"
          copy={copy.reason}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <SubmitButton
          className="w-full"
          loading={isPending}
          label={copy.submitLabel}
          loadingLabel={copy.submittingLabel}
        />
      </form>
    </FormShell>
  )
}
