import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useFieldArray, useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import {
  Field,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Textarea } from "@workspace/ui/components/textarea"

import type { ReviewRatingScale } from "../types.js"
import {
  ReviewFormSchema,
  UpdateReviewFormSchema,
  type ReviewFormInput,
  type ReviewFormValues,
  type UpdateReviewFormInput,
  type UpdateReviewFormValues,
} from "./review-form-schema.js"
import type {
  ReviewFormCopy,
  UpdateReviewFormCopy,
} from "./review-form-types.js"

export type ReviewFormProps = {
  copy: ReviewFormCopy
  defaultValues: ReviewFormInput
  cycleSource: AsyncOptionsSource
  cycleCombobox: AsyncComboboxCopy
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  onSubmit: (values: ReviewFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// A review starts for an ACTIVE employee (D-PERF-10, server-enforced);
// the template is the cycle's own — the server snapshots it at creation,
// so this form has no template picker.
export function ReviewForm({
  copy,
  defaultValues,
  cycleSource,
  cycleCombobox,
  employeeSource,
  employeeCombobox,
  onSubmit,
  isPending,
  errorMessage,
}: ReviewFormProps) {
  const form = useForm<ReviewFormInput, unknown, ReviewFormValues>({
    resolver: zodResolver(ReviewFormSchema),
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
          name="cycleId"
          copy={copy.cycle}
          comboboxCopy={cycleCombobox}
          source={cycleSource}
          disabled={isPending}
          placeholder={copy.cycle.placeholder}
        />
        <AsyncComboboxField
          control={form.control}
          name="employeeId"
          copy={copy.employee}
          comboboxCopy={employeeCombobox}
          source={employeeSource}
          disabled={isPending}
          placeholder={copy.employee.placeholder}
        />
        <SubmitButton loading={isPending} label={copy.submit} loadingLabel={copy.submitting} />
      </form>
    </FormShell>
  )
}

export type UpdateReviewFormProps = {
  copy: UpdateReviewFormCopy
  defaultValues: UpdateReviewFormInput
  /** The review's snapshotted rating scale (data, shown as muted text). */
  ratingScale: ReviewRatingScale | null
  onSubmit: (values: UpdateReviewFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

function RatingScaleNote({
  ratingScale,
}: {
  ratingScale: ReviewRatingScale | null
}) {
  if (!ratingScale) return null
  return (
    <p className="text-xs text-muted-foreground">
      {ratingScale.labels
        .map((label) => `${label.value}: ${label.label}`)
        .join(" · ")}
    </p>
  )
}

function SectionFields({
  control,
  prefix,
  title,
  ratingScale,
  sectionTextPlaceholder,
  sectionRatingLabel,
  isPending,
}: {
  control: ReturnType<
    typeof useForm<UpdateReviewFormInput, unknown, UpdateReviewFormValues>
  >["control"]
  prefix: "selfSections" | "managerSections"
  title: string
  ratingScale: ReviewRatingScale | null
  sectionTextPlaceholder: string
  sectionRatingLabel: string
  isPending: boolean
}) {
  const { fields } = useFieldArray({ control, name: prefix })
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      <RatingScaleNote ratingScale={ratingScale} />
      {fields.map((field, index) => (
        <div
          key={field.id}
          className="flex flex-col gap-3 rounded-md border p-3"
        >
          <h4 className="text-sm font-medium text-foreground">
            {field.title}
          </h4>
          <Controller
            control={control}
            name={
              `${prefix}.${index}.text` as
                | `selfSections.${number}.text`
                | `managerSections.${number}.text`
            }
            render={({ field: textField, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={textField.name}>
                  {field.title}
                </FieldLabel>
                <Textarea
                  {...textField}
                  id={textField.name}
                  value={textField.value ?? ""}
                  placeholder={sectionTextPlaceholder}
                  disabled={isPending}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <InputField
            control={control}
            name={
              `${prefix}.${index}.rating` as
                | `selfSections.${number}.rating`
                | `managerSections.${number}.rating`
            }
            type="number"
            inputMode="numeric"
            copy={{ label: sectionRatingLabel }}
            disabled={isPending || ratingScale === null}
          />
        </div>
      ))}
    </div>
  )
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Status moves through PATCH (D-PERF-17): DRAFT → IN_PROGRESS →
// SUBMITTED → REVIEWED; CLOSED is reached through the close endpoint
// only, never the select.
export function UpdateReviewForm({
  copy,
  defaultValues,
  ratingScale,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateReviewFormProps) {
  const form = useForm<UpdateReviewFormInput, unknown, UpdateReviewFormValues>({
    resolver: zodResolver(UpdateReviewFormSchema),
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
        <div className="grid gap-6 md:grid-cols-2">
          <SectionFields
            control={form.control}
            prefix="selfSections"
            title={copy.selfSectionsTitle}
            ratingScale={ratingScale}
            sectionTextPlaceholder={copy.sectionText.placeholder}
            sectionRatingLabel={copy.sectionRating.label}
            isPending={isPending}
          />
          <SectionFields
            control={form.control}
            prefix="managerSections"
            title={copy.managerSectionsTitle}
            ratingScale={ratingScale}
            sectionTextPlaceholder={copy.sectionText.placeholder}
            sectionRatingLabel={copy.sectionRating.label}
            isPending={isPending}
          />
        </div>
        {ratingScale === null ? (
          <p className="text-sm text-muted-foreground" role="note">
            {copy.noRatingScale}
          </p>
        ) : null}
        <InputField
          control={form.control}
          name="finalRating"
          type="number"
          inputMode="numeric"
          copy={copy.finalRating}
          disabled={isPending || ratingScale === null}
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
        <SubmitButton loading={isPending} label={copy.submit} loadingLabel={copy.submitting} />
      </form>
    </FormShell>
  )
}
