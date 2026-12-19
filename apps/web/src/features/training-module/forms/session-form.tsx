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
  createSessionFormSchema,
  createUpdateSessionFormSchema,
  type SessionFormInput,
  type SessionFormValues,
  type UpdateSessionFormInput,
  type UpdateSessionFormValues,
} from "./session-form-schema.js"
import type {
  SessionFormCopy,
  UpdateSessionFormCopy,
} from "./session-form-types.js"

export type SessionFormProps = {
  copy: SessionFormCopy
  defaultValues: SessionFormInput
  courseSource: AsyncOptionsSource
  courseCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected course, so its name shows before the list loads. */
  courseInitialOption?: ComboboxOption | null
  trainerSource: AsyncOptionsSource
  trainerCombobox: AsyncComboboxCopy
  trainerInitialOption?: ComboboxOption | null
  onSubmit: (values: SessionFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function SessionForm({
  copy,
  defaultValues,
  courseSource,
  courseCombobox,
  courseInitialOption,
  trainerSource,
  trainerCombobox,
  trainerInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: SessionFormProps) {
  const schema = useMemo(
    () => createSessionFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<SessionFormInput, unknown, SessionFormValues>({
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
          name="courseId"
          copy={copy.course}
          comboboxCopy={courseCombobox}
          source={courseSource}
          initialOption={courseInitialOption}
          disabled={isPending}
          placeholder={copy.course.placeholder}
        />
        <InputField
          control={form.control}
          name="titleEn"
          copy={copy.titleEn}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="titleAr"
          copy={copy.titleAr}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="startsAt"
          type="datetime-local"
          copy={copy.startsAt}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="endsAt"
          type="datetime-local"
          copy={copy.endsAt}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="location"
          copy={copy.location}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="capacity"
          type="number"
          inputMode="numeric"
          copy={copy.capacity}
          disabled={isPending}
        />
        <AsyncComboboxField
          control={form.control}
          name="trainerEmployeeId"
          copy={copy.trainerEmployee}
          comboboxCopy={trainerCombobox}
          source={trainerSource}
          initialOption={trainerInitialOption}
          disabled={isPending}
          placeholder={copy.trainerEmployee.placeholder}
        />
        <InputField
          control={form.control}
          name="trainerName"
          copy={copy.trainerName}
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

export type UpdateSessionFormProps = {
  copy: UpdateSessionFormCopy
  defaultValues: UpdateSessionFormInput
  trainerSource: AsyncOptionsSource
  trainerCombobox: AsyncComboboxCopy
  trainerInitialOption?: ComboboxOption | null
  onSubmit: (values: UpdateSessionFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// The course is immutable after creation (the PATCH schema has no
// courseId); status moves through PATCH and CANCELLED is reached
// through the cancel dialog only.
export function UpdateSessionForm({
  copy,
  defaultValues,
  trainerSource,
  trainerCombobox,
  trainerInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateSessionFormProps) {
  const updateSchema = useMemo(
    () => createUpdateSessionFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    UpdateSessionFormInput,
    unknown,
    UpdateSessionFormValues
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
          name="titleEn"
          copy={copy.titleEn}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="titleAr"
          copy={copy.titleAr}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="startsAt"
          type="datetime-local"
          copy={copy.startsAt}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="endsAt"
          type="datetime-local"
          copy={copy.endsAt}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="location"
          copy={copy.location}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="capacity"
          type="number"
          inputMode="numeric"
          copy={copy.capacity}
          disabled={isPending}
        />
        <AsyncComboboxField
          control={form.control}
          name="trainerEmployeeId"
          copy={copy.trainerEmployee}
          comboboxCopy={trainerCombobox}
          source={trainerSource}
          initialOption={trainerInitialOption}
          disabled={isPending}
          placeholder={copy.trainerEmployee.placeholder}
        />
        <InputField
          control={form.control}
          name="trainerName"
          copy={copy.trainerName}
          disabled={isPending}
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
