import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { Controller, useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  createEnrollmentFormSchema,
  createUpdateEnrollmentFormSchema,
  type EnrollmentFormInput,
  type EnrollmentFormValues,
  type UpdateEnrollmentFormInput,
  type UpdateEnrollmentFormValues,
} from "./enrollment-form-schema.js"
import type {
  EnrollmentFormCopy,
  UpdateEnrollmentFormCopy,
} from "./enrollment-form-types.js"

export type EnrollmentFormProps = {
  copy: EnrollmentFormCopy
  defaultValues: EnrollmentFormInput
  sessionSource: AsyncOptionsSource
  sessionCombobox: AsyncComboboxCopy
  sessionInitialOption?: ComboboxOption | null
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  onSubmit: (values: EnrollmentFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function EnrollmentForm({
  copy,
  defaultValues,
  sessionSource,
  sessionCombobox,
  sessionInitialOption,
  employeeSource,
  employeeCombobox,
  onSubmit,
  isPending,
  errorMessage,
}: EnrollmentFormProps) {
  const schema = useMemo(
    () => createEnrollmentFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<EnrollmentFormInput, unknown, EnrollmentFormValues>({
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
        <AsyncComboboxField
          control={form.control}
          name="sessionId"
          copy={copy.session}
          comboboxCopy={sessionCombobox}
          source={sessionSource}
          initialOption={sessionInitialOption}
          disabled={isPending}
          placeholder={copy.session.placeholder}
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
        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{copy.notes.label}</FieldLabel>
              <Textarea
                {...field}
                id={field.name}
                value={field.value ?? ""}
                placeholder={copy.notes.placeholder}
                disabled={isPending}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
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

export type UpdateEnrollmentFormProps = {
  copy: UpdateEnrollmentFormCopy
  defaultValues: UpdateEnrollmentFormInput
  onSubmit: (values: UpdateEnrollmentFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// Attendance and result move through PATCH; CANCELLED is reached
// through the cancel dialog only, and a result is recorded only for
// an ATTENDED enrollment (D-TRN-4).
export function UpdateEnrollmentForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateEnrollmentFormProps) {
  const updateSchema = useMemo(
    () => createUpdateEnrollmentFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    UpdateEnrollmentFormInput,
    unknown,
    UpdateEnrollmentFormValues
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
        {copy.statusOptions.length > 0 ? (
          <SelectField
            control={form.control}
            name="status"
            copy={copy.status}
            options={copy.statusOptions}
            disabled={isPending}
          />
        ) : null}
        <SelectField
          control={form.control}
          name="result"
          copy={copy.result}
          options={copy.resultOptions}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{copy.notes.label}</FieldLabel>
              <Textarea
                {...field}
                id={field.name}
                value={field.value ?? ""}
                placeholder={copy.notes.placeholder}
                disabled={isPending}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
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
