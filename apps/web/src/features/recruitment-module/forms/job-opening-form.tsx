import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  AsyncComboboxField,
  FormShell,
  InputField,
  SubmitButton,
  TextareaField,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
  type ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  JobOpeningFormSchema,
  type JobOpeningFormInput,
  type JobOpeningFormValues,
} from "./job-opening-form-schema.js"
import type { JobOpeningFormCopy } from "./job-opening-form-types.js"

export type JobOpeningFormProps = {
  copy: JobOpeningFormCopy
  defaultValues: JobOpeningFormInput
  positionSource: AsyncOptionsSource
  positionCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected position, so its name shows before the list loads. */
  positionInitialOption?: ComboboxOption | null
  onSubmit: (values: JobOpeningFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function JobOpeningForm({
  copy,
  defaultValues,
  positionSource,
  positionCombobox,
  positionInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: JobOpeningFormProps) {
  const form = useForm<JobOpeningFormInput, unknown, JobOpeningFormValues>({
    resolver: zodResolver(JobOpeningFormSchema),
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
          name="positionId"
          copy={copy.position}
          comboboxCopy={positionCombobox}
          source={positionSource}
          initialOption={positionInitialOption}
          disabled={isPending}
          placeholder={copy.position.placeholder}
        />
        <InputField
          control={form.control}
          name="headcount"
          type="number"
          copy={copy.headcount}
          disabled={isPending}
          placeholder={copy.headcount.placeholder}
        />
        <TextareaField
          control={form.control}
          name="descriptionEn"
          copy={copy.descriptionEn}
          disabled={isPending}
          placeholder={copy.descriptionEn.placeholder}
        />
        <TextareaField
          control={form.control}
          name="descriptionAr"
          copy={copy.descriptionAr}
          disabled={isPending}
          placeholder={copy.descriptionAr.placeholder}
        />
        <SubmitButton pending={isPending}>
          {isPending ? copy.submitting : copy.submit}
        </SubmitButton>
      </form>
    </FormShell>
  )
}
