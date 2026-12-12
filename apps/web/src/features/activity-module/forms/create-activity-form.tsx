import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"
import { Label } from "@workspace/ui/components/label"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  createActivityFormSchema,
  type CreateActivityFormInput,
  type CreateActivityFormValues,
} from "./activity-form-schema.js"
import type { ActivityFormCopy } from "./activity-form-types.js"
import type { ActivityParentKind } from "../types.js"

export type CreateActivityFormProps = {
  copy: ActivityFormCopy
  defaultValues: CreateActivityFormInput
  /** When set, the parent is fixed and its picker is hidden. */
  fixedParent?: { kind: ActivityParentKind; id: string } | null
  leadSource: AsyncOptionsSource
  opportunitySource: AsyncOptionsSource
  assigneeSource: AsyncOptionsSource
  comboboxCopy: AsyncComboboxCopy
  /** Edit forms: the already-selected assignee, so its name shows before the list loads. */
  assigneeInitialOption?: ComboboxOption | null
  onSubmit: (values: CreateActivityFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CreateActivityForm({
  copy,
  defaultValues,
  fixedParent,
  leadSource,
  opportunitySource,
  assigneeSource,
  comboboxCopy,
  assigneeInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: CreateActivityFormProps) {
  const schema = useMemo(
    () => createActivityFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    CreateActivityFormInput,
    unknown,
    CreateActivityFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues,
  })

  const parentKind = useWatch({ control: form.control, name: "parentKind" })
  const type = useWatch({ control: form.control, name: "type" })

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
        {fixedParent ? null : (
          <>
            <SelectField
              control={form.control}
              name="parentKind"
              copy={copy.parentKind}
              options={[
                { value: "lead", label: copy.lead.label },
                { value: "opportunity", label: copy.opportunity.label },
              ]}
              disabled={isPending}
            />
            {parentKind === "lead" ? (
              <AsyncComboboxField
                control={form.control}
                name="leadId"
                copy={copy.lead}
                comboboxCopy={comboboxCopy}
                source={leadSource}
                disabled={isPending}
                placeholder={copy.lead.placeholder}
              />
            ) : (
              <AsyncComboboxField
                control={form.control}
                name="opportunityId"
                copy={copy.opportunity}
                comboboxCopy={comboboxCopy}
                source={opportunitySource}
                disabled={isPending}
                placeholder={copy.opportunity.placeholder}
              />
            )}
          </>
        )}
        <SelectField
          control={form.control}
          name="type"
          copy={copy.type}
          options={copy.type.options ?? []}
          disabled={isPending}
        />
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
        {type === "TASK" ? (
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
