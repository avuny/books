import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  FeedbackRequestFormSchema,
  RespondFeedbackRequestFormSchema,
  type FeedbackRequestFormInput,
  type FeedbackRequestFormValues,
  type RespondFeedbackRequestFormInput,
  type RespondFeedbackRequestFormValues,
} from "./feedback-request-form-schema.js"
import type {
  FeedbackRequestFormCopy,
  RespondFeedbackRequestFormCopy,
} from "./feedback-request-form-types.js"

export type FeedbackRequestFormProps = {
  copy: FeedbackRequestFormCopy
  defaultValues: FeedbackRequestFormInput
  respondentSource: AsyncOptionsSource
  respondentCombobox: AsyncComboboxCopy
  onSubmit: (values: FeedbackRequestFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// The respondent is the named employee (D-PERF-6); anonymity is a
// per-request flag that defaults to true (D-PERF-20).
export function FeedbackRequestForm({
  copy,
  defaultValues,
  respondentSource,
  respondentCombobox,
  onSubmit,
  isPending,
  errorMessage,
}: FeedbackRequestFormProps) {
  const form = useForm<
    FeedbackRequestFormInput,
    unknown,
    FeedbackRequestFormValues
  >({
    resolver: zodResolver(FeedbackRequestFormSchema),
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
          name="respondentId"
          copy={copy.respondent}
          comboboxCopy={respondentCombobox}
          source={respondentSource}
          disabled={isPending}
          placeholder={copy.respondent.placeholder}
        />
        <Controller
          control={form.control}
          name="isAnonymous"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={field.value ?? false}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              {copy.isAnonymous.label}
            </label>
          )}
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

export type RespondFeedbackRequestFormProps = {
  copy: RespondFeedbackRequestFormCopy
  defaultValues: RespondFeedbackRequestFormInput
  onSubmit: (values: RespondFeedbackRequestFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Offered on every INVITED request; the server refuses non-respondents
// (D-PERF-6, HR_FEEDBACK_FORBIDDEN).
export function RespondFeedbackRequestForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: RespondFeedbackRequestFormProps) {
  const form = useForm<
    RespondFeedbackRequestFormInput,
    unknown,
    RespondFeedbackRequestFormValues
  >({
    resolver: zodResolver(RespondFeedbackRequestFormSchema),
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
          name="response.rating"
          type="number"
          inputMode="numeric"
          copy={copy.responseRating}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="response.text"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>
                {copy.responseText.label}
              </FieldLabel>
              <Textarea
                {...field}
                id={field.name}
                value={field.value ?? ""}
                placeholder={copy.responseText.placeholder}
                disabled={isPending}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="isAnonymous"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={field.value ?? false}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              {copy.isAnonymous.label}
            </label>
          )}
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
