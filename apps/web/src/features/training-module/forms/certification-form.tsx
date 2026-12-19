import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"

import {
  createCertificationFormSchema,
  createUpdateCertificationFormSchema,
  type CertificationFormInput,
  type CertificationFormValues,
  type UpdateCertificationFormInput,
  type UpdateCertificationFormValues,
} from "./certification-form-schema.js"
import type {
  CertificationFormCopy,
  UpdateCertificationFormCopy,
} from "./certification-form-types.js"

export type CertificationFormProps = {
  copy: CertificationFormCopy
  defaultValues: CertificationFormInput
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  courseSource: AsyncOptionsSource
  courseCombobox: AsyncComboboxCopy
  onSubmit: (values: CertificationFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CertificationForm({
  copy,
  defaultValues,
  employeeSource,
  employeeCombobox,
  courseSource,
  courseCombobox,
  onSubmit,
  isPending,
  errorMessage,
}: CertificationFormProps) {
  const schema = useMemo(
    () => createCertificationFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    CertificationFormInput,
    unknown,
    CertificationFormValues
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
        <AsyncComboboxField
          control={form.control}
          name="employeeId"
          copy={copy.employee}
          comboboxCopy={employeeCombobox}
          source={employeeSource}
          disabled={isPending}
          placeholder={copy.employee.placeholder}
        />
        <AsyncComboboxField
          control={form.control}
          name="courseId"
          copy={copy.course}
          comboboxCopy={courseCombobox}
          source={courseSource}
          disabled={isPending}
          placeholder={copy.course.placeholder}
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
        <InputField
          control={form.control}
          name="certificateNumber"
          copy={copy.certificateNumber}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="issuedOn"
          type="date"
          copy={copy.issuedOn}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="expiresOn"
          type="date"
          copy={copy.expiresOn}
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

export type UpdateCertificationFormProps = {
  copy: UpdateCertificationFormCopy
  defaultValues: UpdateCertificationFormInput
  onSubmit: (values: UpdateCertificationFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// Employee and course are immutable; revoking is the dedicated
// revoke dialog, never a field here.
export function UpdateCertificationForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateCertificationFormProps) {
  const updateSchema = useMemo(
    () => createUpdateCertificationFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    UpdateCertificationFormInput,
    unknown,
    UpdateCertificationFormValues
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
        <InputField
          control={form.control}
          name="certificateNumber"
          copy={copy.certificateNumber}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="issuedOn"
          type="date"
          copy={copy.issuedOn}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="expiresOn"
          type="date"
          copy={copy.expiresOn}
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
