import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { Controller, useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  createCourseFormSchema,
  createUpdateCourseFormSchema,
  type CourseFormInput,
  type CourseFormValues,
  type UpdateCourseFormInput,
  type UpdateCourseFormValues,
} from "./course-form-schema.js"
import type {
  CourseFormCopy,
  UpdateCourseFormCopy,
} from "./course-form-types.js"

export type CourseFormProps = {
  copy: CourseFormCopy
  defaultValues: CourseFormInput
  onSubmit: (values: CourseFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

function CourseFields({
  copy,
  form,
  isPending,
}: {
  copy: CourseFormCopy
  form: ReturnType<typeof useForm<CourseFormInput, unknown, CourseFormValues>>
  isPending: boolean
}) {
  return (
    <>
      <InputField
        control={form.control}
        name="code"
        copy={copy.code}
        disabled={isPending}
      />
      <InputField
        control={form.control}
        name="nameEn"
        copy={copy.nameEn}
        disabled={isPending}
      />
      <InputField
        control={form.control}
        name="nameAr"
        copy={copy.nameAr}
        disabled={isPending}
      />
      <Controller
        control={form.control}
        name="descriptionEn"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={field.name}>
              {copy.descriptionEn.label}
            </FieldLabel>
            <Textarea
              {...field}
              id={field.name}
              value={field.value ?? ""}
              placeholder={copy.descriptionEn.placeholder}
              disabled={isPending}
              aria-invalid={fieldState.invalid}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="descriptionAr"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={field.name}>
              {copy.descriptionAr.label}
            </FieldLabel>
            <Textarea
              {...field}
              id={field.name}
              value={field.value ?? ""}
              placeholder={copy.descriptionAr.placeholder}
              disabled={isPending}
              aria-invalid={fieldState.invalid}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
      <InputField
        control={form.control}
        name="durationMinutes"
        type="number"
        inputMode="numeric"
        copy={copy.durationMinutes}
        disabled={isPending}
      />
      <InputField
        control={form.control}
        name="providerName"
        copy={copy.providerName}
        disabled={isPending}
      />
      <InputField
        control={form.control}
        name="validityMonths"
        type="number"
        inputMode="numeric"
        copy={copy.validityMonths}
        disabled={isPending}
      />
      <Controller
        control={form.control}
        name="mandatory"
        render={({ field }) => (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={field.value ?? false}
              onChange={(e) => field.onChange(e.target.checked)}
              disabled={isPending}
              className="size-4 accent-primary"
            />
            {copy.mandatory.label}
          </label>
        )}
      />
    </>
  )
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CourseForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: CourseFormProps) {
  const schema = useMemo(
    () => createCourseFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<CourseFormInput, unknown, CourseFormValues>({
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
        <CourseFields copy={copy} form={form} isPending={isPending} />
        <SubmitButton
          loading={isPending}
          label={copy.submit}
          loadingLabel={copy.submitting}
        />
      </form>
    </FormShell>
  )
}

export type UpdateCourseFormProps = {
  copy: UpdateCourseFormCopy
  defaultValues: UpdateCourseFormInput
  onSubmit: (values: UpdateCourseFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// Status moves through PATCH (archive / un-archive, D-TRN-2); the
// select offers only the legal target from the current status.
export function UpdateCourseForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateCourseFormProps) {
  const updateSchema = useMemo(
    () => createUpdateCourseFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<UpdateCourseFormInput, unknown, UpdateCourseFormValues>({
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
        <CourseFields copy={copy} form={form as never} isPending={isPending} />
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
