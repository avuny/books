import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"

import {
  AsyncComboboxField,
  InputField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import { CheckboxField } from "@/features/lib/forms/checkbox-field.js"
import { Label } from "@workspace/ui/components/label"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  completeActivityFormSchema,
  getCompleteActivityDefaults,
  type CompleteActivityFormInput,
  type CompleteActivityFormValues,
} from "./activity-form-schema.js"
import type { CompleteActivityFormCopy } from "./activity-form-types.js"

export type CompleteActivityFormProps = {
  copy: CompleteActivityFormCopy
  assigneeSource: AsyncOptionsSource
  comboboxCopy: AsyncComboboxCopy
  onSubmit: (values: CompleteActivityFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Completing never changes the parent record's status (ACT-R3).
export function CompleteActivityForm({
  copy,
  assigneeSource,
  comboboxCopy,
  onSubmit,
  isPending,
  errorMessage,
}: CompleteActivityFormProps) {
  const schema = useMemo(
    () => completeActivityFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    CompleteActivityFormInput,
    unknown,
    CompleteActivityFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues: getCompleteActivityDefaults(),
  })

  const createFollowUp = useWatch({
    control: form.control,
    name: "createFollowUp",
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
        <Label htmlFor="activity-outcome">{copy.outcome.label}</Label>
        <Textarea
          id="activity-outcome"
          rows={3}
          placeholder={copy.outcome.placeholder}
          disabled={isPending}
          {...form.register("outcome")}
        />
        {form.formState.errors.outcome ? (
          <p className="text-sm text-destructive">
            {form.formState.errors.outcome.message}
          </p>
        ) : null}
      </div>
      <CheckboxField
        control={form.control}
        name="createFollowUp"
        label={copy.createFollowUpLabel}
        disabled={isPending}
      />
      {createFollowUp ? (
        <div className="space-y-6 border-s-2 border-border ps-4">
          <InputField
            control={form.control}
            name="followUpTitle"
            copy={copy.followUpTitle}
            type="text"
            autoComplete="off"
            disabled={isPending}
          />
          <div className="space-y-2">
            <Label htmlFor="activity-follow-up-body">
              {copy.followUpBody.label}
            </Label>
            <Textarea
              id="activity-follow-up-body"
              rows={3}
              placeholder={copy.followUpBody.placeholder}
              disabled={isPending}
              {...form.register("followUpBody")}
            />
            {form.formState.errors.followUpBody ? (
              <p className="text-sm text-destructive">
                {form.formState.errors.followUpBody.message}
              </p>
            ) : null}
          </div>
          <InputField
            control={form.control}
            name="followUpDueAt"
            copy={copy.followUpDueAt}
            type="datetime-local"
            disabled={isPending}
          />
          <AsyncComboboxField
            control={form.control}
            name="followUpAssigneeId"
            copy={copy.followUpAssignee}
            comboboxCopy={comboboxCopy}
            source={assigneeSource}
            disabled={isPending}
            placeholder={copy.followUpAssignee.placeholder}
          />
        </div>
      ) : null}
      <SubmitButton
        className="w-full"
        loading={isPending}
        label={copy.submitLabel}
        loadingLabel={copy.submittingLabel}
      />
    </form>
  )
}
