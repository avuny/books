import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"

import {
  createApplicantFormSchema,
  type ApplicantFormInput,
  type ApplicantFormValues,
} from "./applicant-form-schema.js"
import type { ApplicantFormCopy } from "./applicant-form-types.js"
import type { ApplicantSource } from "../types.js"

export type ApplicantFormProps = {
  copy: ApplicantFormCopy
  defaultValues: ApplicantFormInput
  sourceOptions: { value: ApplicantSource; label: string }[]
  onSubmit: (values: ApplicantFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
  /** Shown under the form when the server reported a duplicate contact. */
  duplicateWarning?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ApplicantForm({
  copy,
  defaultValues,
  sourceOptions,
  onSubmit,
  isPending,
  errorMessage,
  duplicateWarning,
}: ApplicantFormProps) {
  const schema = useMemo(
    () => createApplicantFormSchema(copy.validation),
    [copy.validation]
  )

  const form = useForm<ApplicantFormInput, unknown, ApplicantFormValues>({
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
          name="fullName"
          copy={copy.fullName}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="email"
          type="email"
          copy={copy.email}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="phone"
          type="tel"
          copy={copy.phone}
          disabled={isPending}
        />
        <SelectField
          control={form.control}
          name="source"
          copy={copy.source}
          options={sourceOptions}
          disabled={isPending}
          placeholder={copy.source.placeholder}
        />
        {duplicateWarning ? (
          <p role="status" className="text-sm text-muted-foreground">
            {duplicateWarning}
          </p>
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
