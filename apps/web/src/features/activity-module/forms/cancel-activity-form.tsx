import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { SubmitButton } from "@workspace/ui/blocks/form"
import { Label } from "@workspace/ui/components/label"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  cancelActivityFormSchema,
  getCancelActivityDefaults,
  type CancelActivityFormInput,
  type CancelActivityFormValues,
} from "./activity-form-schema.js"
import type { CancelActivityFormCopy } from "./activity-form-types.js"

export type CancelActivityFormProps = {
  copy: CancelActivityFormCopy
  onSubmit: (values: CancelActivityFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CancelActivityForm({
  copy,
  onSubmit,
  isPending,
  errorMessage,
}: CancelActivityFormProps) {
  const schema = useMemo(
    () => cancelActivityFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    CancelActivityFormInput,
    unknown,
    CancelActivityFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues: getCancelActivityDefaults(),
  })

  return (
    <form
      onSubmit={form.handleSubmit((values) => onSubmit(values))}
      noValidate
      className="space-y-6"
    >
      {errorMessage ? (
        <p className="text-sm text-destructive" role="alert">
          {errorMessage}
        </p>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="activity-cancel-reason">{copy.reason.label}</Label>
        <Textarea
          id="activity-cancel-reason"
          rows={3}
          placeholder={copy.reason.placeholder}
          disabled={isPending}
          {...form.register("reason")}
        />
        {form.formState.errors.reason ? (
          <p className="text-sm text-destructive">
            {form.formState.errors.reason.message}
          </p>
        ) : null}
      </div>
      <SubmitButton
        className="w-full"
        loading={isPending}
        label={copy.submitLabel}
        loadingLabel={copy.submittingLabel}
      />
    </form>
  )
}
