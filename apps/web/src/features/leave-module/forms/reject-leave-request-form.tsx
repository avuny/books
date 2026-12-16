import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import { createRejectLeaveRequestFormSchema } from "./reject-leave-request-form-schema.js"
import type { RejectLeaveRequestFormCopy } from "./reject-leave-request-form-types.js"

export type RejectLeaveRequestFormProps = {
  copy: RejectLeaveRequestFormCopy
  onSubmit: (values: { reason: string }) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function RejectLeaveRequestForm({
  copy,
  onSubmit,
  isPending,
  errorMessage,
}: RejectLeaveRequestFormProps) {
  const schema = useMemo(
    () => createRejectLeaveRequestFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<{ reason: string }>({
    resolver: zodResolver(schema),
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
