import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"

import {
  InterviewFormSchema,
  type InterviewFormInput,
  type InterviewFormValues,
} from "./interview-form-schema.js"
import type { InterviewFormCopy } from "./interview-form-types.js"

export type InterviewFormProps = {
  copy: InterviewFormCopy
  defaultValues: InterviewFormInput
  onSubmit: (values: InterviewFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Interviewer ids are entered one uuid per line; membership in the org
// is validated by the server (D-REC-21 open question).
export function InterviewForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: InterviewFormProps) {
  const form = useForm<InterviewFormInput, unknown, InterviewFormValues>({
    resolver: zodResolver(InterviewFormSchema),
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
          name="scheduledAt"
          type="datetime-local"
          copy={copy.scheduledAt}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="interviewerIdsText"
          copy={copy.interviewerIdsText}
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
