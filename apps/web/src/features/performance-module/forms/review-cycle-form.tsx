import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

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

import {
  createReviewCycleFormSchema,
  createUpdateReviewCycleFormSchema,
  type ReviewCycleFormInput,
  type ReviewCycleFormValues,
  type UpdateReviewCycleFormInput,
  type UpdateReviewCycleFormValues,
} from "./review-cycle-form-schema.js"
import type {
  ReviewCycleFormCopy,
  UpdateReviewCycleFormCopy,
} from "./review-cycle-form-types.js"

export type ReviewCycleFormProps = {
  copy: ReviewCycleFormCopy
  defaultValues: ReviewCycleFormInput
  onSubmit: (values: ReviewCycleFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// A cycle is created before its template (D-PERF-3): the create form
// has no template picker; the update form adds one.
export function ReviewCycleForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: ReviewCycleFormProps) {
  const schema = useMemo(
    () => createReviewCycleFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<ReviewCycleFormInput, unknown, ReviewCycleFormValues>({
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
          name="name"
          copy={copy.name}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="periodStart"
          type="date"
          copy={copy.periodStart}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="periodEnd"
          type="date"
          copy={copy.periodEnd}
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

export type UpdateReviewCycleFormProps = {
  copy: UpdateReviewCycleFormCopy
  defaultValues: UpdateReviewCycleFormInput
  templateSource: AsyncOptionsSource
  templateCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected template, so its name shows before the list loads. */
  templateInitialOption?: ComboboxOption | null
  onSubmit: (values: UpdateReviewCycleFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Status moves through PATCH (D-PERF-17): DRAFT → OPEN; CLOSED is
// reached through the close endpoint only, never the select.
export function UpdateReviewCycleForm({
  copy,
  defaultValues,
  templateSource,
  templateCombobox,
  templateInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateReviewCycleFormProps) {
  const updateSchema = useMemo(
    () => createUpdateReviewCycleFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    UpdateReviewCycleFormInput,
    unknown,
    UpdateReviewCycleFormValues
  >({
    resolver: zodResolver(updateSchema),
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
          name="name"
          copy={copy.name}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="periodStart"
          type="date"
          copy={copy.periodStart}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="periodEnd"
          type="date"
          copy={copy.periodEnd}
          disabled={isPending}
        />
        <AsyncComboboxField
          control={form.control}
          name="templateId"
          copy={copy.template}
          comboboxCopy={templateCombobox}
          source={templateSource}
          initialOption={templateInitialOption}
          disabled={isPending}
          placeholder={copy.template.placeholder}
        />
        {copy.statusOptions.length > 0 ? (
          <SelectField
            control={form.control}
            name="status"
            copy={copy.status}
            options={copy.statusOptions}
            disabled={isPending}
          />
        ) : null}
        <SubmitButton
          loading={isPending}
          label={copy.submit}
          loadingLabel={copy.submitting}
        />
      </form>
    </FormShell>
  )
}
