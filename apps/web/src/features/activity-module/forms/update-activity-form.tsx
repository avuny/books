import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"
import { Label } from "@workspace/ui/components/label"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  updateActivityFormSchema,
  type UpdateActivityFormInput,
  type UpdateActivityFormValues,
} from "./activity-form-schema.js"
import type { ActivityFormCopy } from "./activity-form-types.js"

export type UpdateActivityFormProps = {
  copy: ActivityFormCopy
  defaultValues: UpdateActivityFormInput
  assigneeSource: AsyncOptionsSource
  comboboxCopy: AsyncComboboxCopy
  /** The already-selected assignee, so its name shows before the list loads. */
  assigneeInitialOption?: ComboboxOption | null
  /** True when the activity is a TASK (only then is a due date shown). */
  isTask: boolean
  onSubmit: (values: UpdateActivityFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// The parent and the type never change (ACT-R4) and are not shown here.
export function UpdateActivityForm({
  copy,
  defaultValues,
  assigneeSource,
  comboboxCopy,
  assigneeInitialOption,
  isTask,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateActivityFormProps) {
  const schema = useMemo(
    () => updateActivityFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    UpdateActivityFormInput,
    unknown,
    UpdateActivityFormValues
  >({
    resolver: zodResolver(schema),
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
          name="title"
          copy={copy.titleField}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <div className="space-y-2">
          <Label htmlFor="activity-body">{copy.body.label}</Label>
          <Textarea
            id="activity-body"
            rows={3}
            placeholder={copy.body.placeholder}
            disabled={isPending}
            {...form.register("body")}
          />
          {form.formState.errors.body ? (
            <p className="text-sm text-destructive">
              {form.formState.errors.body.message}
            </p>
          ) : null}
        </div>
        {isTask ? (
          <InputField
            control={form.control}
            name="dueAt"
            copy={copy.dueAt}
            type="datetime-local"
            disabled={isPending}
          />
        ) : null}
        <AsyncComboboxField
          control={form.control}
          name="assigneeId"
          copy={copy.assignee}
          comboboxCopy={comboboxCopy}
          source={assigneeSource}
          initialOption={assigneeInitialOption}
          disabled={isPending}
          placeholder={copy.assignee.placeholder}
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
