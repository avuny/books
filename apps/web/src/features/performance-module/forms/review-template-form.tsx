import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { Controller, useFieldArray, useForm } from "react-hook-form"

import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  createReviewTemplateFormSchema,
  type ReviewTemplateFormInput,
  type ReviewTemplateFormValues,
} from "./review-template-form-schema.js"
import type { ReviewTemplateFormCopy } from "./review-template-form-types.js"

export type ReviewTemplateFormProps = {
  copy: ReviewTemplateFormCopy
  defaultValues: ReviewTemplateFormInput
  onSubmit: (values: ReviewTemplateFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Sections and rating-scale labels are field arrays: a template is
// edited as a whole, and running reviews keep their snapshot, so
// edits here never rewrite them (D-PERF-1 design-package note).
export function ReviewTemplateForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: ReviewTemplateFormProps) {
  const schema = useMemo(
    () => createReviewTemplateFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    ReviewTemplateFormInput,
    unknown,
    ReviewTemplateFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues,
  })

  const {
    fields: sectionFields,
    append: appendSection,
    remove: removeSection,
  } = useFieldArray({ control: form.control, name: "sections" })
  const {
    fields: labelFields,
    append: appendLabel,
    remove: removeLabel,
  } = useFieldArray({ control: form.control, name: "ratingScale.labels" })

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

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-foreground">
            {copy.sectionsTitle}
          </h3>
          {sectionFields.map((field, index) => (
            <div
              key={field.id}
              className="flex flex-col gap-3 rounded-md border p-3"
            >
              <InputField
                control={form.control}
                name={`sections.${index}.key` as `sections.${number}.key`}
                copy={copy.sectionKey}
                disabled={isPending}
              />
              <InputField
                control={form.control}
                name={`sections.${index}.title` as `sections.${number}.title`}
                copy={copy.sectionTitle}
                disabled={isPending}
              />
              <Controller
                control={form.control}
                name={
                  `sections.${index}.description` as `sections.${number}.description`
                }
                render={({ field: textField, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={textField.name}>
                      {copy.sectionDescription.label}
                    </FieldLabel>
                    <Textarea
                      {...textField}
                      id={textField.name}
                      value={textField.value ?? ""}
                      placeholder={copy.sectionDescription.placeholder}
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
                control={form.control}
                name={
                  `sections.${index}.sortOrder` as `sections.${number}.sortOrder`
                }
                type="number"
                inputMode="numeric"
                copy={copy.sortOrder}
                disabled={isPending}
              />
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isPending || sectionFields.length <= 1}
                  onClick={() => removeSection(index)}
                >
                  {copy.remove}
                </Button>
              </div>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() =>
                appendSection({
                  key: "",
                  title: "",
                  description: null,
                  sortOrder: sectionFields.length,
                })
              }
            >
              {copy.add}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-foreground">
            {copy.ratingScaleTitle}
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <InputField
              control={form.control}
              name="ratingScale.min"
              type="number"
              inputMode="numeric"
              copy={copy.ratingMin}
              disabled={isPending}
            />
            <InputField
              control={form.control}
              name="ratingScale.max"
              type="number"
              inputMode="numeric"
              copy={copy.ratingMax}
              disabled={isPending}
            />
          </div>
          {labelFields.map((field, index) => (
            <div
              key={field.id}
              className="flex flex-wrap items-end gap-3 rounded-md border p-3"
            >
              <div className="w-24">
                <InputField
                  control={form.control}
                  name={
                    `ratingScale.labels.${index}.value` as `ratingScale.labels.${number}.value`
                  }
                  type="number"
                  inputMode="numeric"
                  copy={copy.ratingValue}
                  disabled={isPending}
                />
              </div>
              <div className="min-w-40 flex-1">
                <InputField
                  control={form.control}
                  name={
                    `ratingScale.labels.${index}.label` as `ratingScale.labels.${number}.label`
                  }
                  copy={copy.ratingLabel}
                  disabled={isPending}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending || labelFields.length <= 1}
                onClick={() => removeLabel(index)}
              >
                {copy.remove}
              </Button>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => appendLabel({ value: 1, label: "" })}
            >
              {copy.add}
            </Button>
          </div>
        </div>

        <Controller
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={field.value ?? false}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              {copy.isActive.label}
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
