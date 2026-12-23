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
  type ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  createChecklistInstanceFormSchema,
  createUpdateChecklistInstanceFormSchema,
  type ChecklistInstanceFormInput,
  type ChecklistInstanceFormValues,
  type UpdateChecklistInstanceFormInput,
  type UpdateChecklistInstanceFormValues,
} from "./checklist-instance-form-schema.js"
import type {
  ChecklistInstanceFormCopy,
  UpdateChecklistInstanceFormCopy,
} from "./checklist-instance-form-types.js"

export type ChecklistInstanceFormProps = {
  copy: ChecklistInstanceFormCopy
  defaultValues: ChecklistInstanceFormInput
  templateSource: AsyncOptionsSource
  templateCombobox: AsyncComboboxCopy
  employeeSource: AsyncOptionsSource
  employeeCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected template, so its name shows before the list loads. */
  templateInitialOption?: ComboboxOption | null
  onSubmit: (values: ChecklistInstanceFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function ChecklistInstanceForm({
  copy,
  defaultValues,
  templateSource,
  templateCombobox,
  templateInitialOption,
  employeeSource,
  employeeCombobox,
  onSubmit,
  isPending,
  errorMessage,
}: ChecklistInstanceFormProps) {
  const schema = useMemo(
    () => createChecklistInstanceFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    ChecklistInstanceFormInput,
    unknown,
    ChecklistInstanceFormValues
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
          name="templateId"
          copy={copy.template}
          comboboxCopy={templateCombobox}
          source={templateSource}
          initialOption={templateInitialOption}
          disabled={isPending}
          placeholder={copy.template.placeholder}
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
        <InputField
          control={form.control}
          name="startDate"
          type="date"
          copy={copy.startDate}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="dueDate"
          type="date"
          copy={copy.dueDate}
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

export type UpdateChecklistInstanceFormProps = {
  copy: UpdateChecklistInstanceFormCopy
  defaultValues: UpdateChecklistInstanceFormInput
  onSubmit: (values: UpdateChecklistInstanceFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Only the due date and the notes are editable; status moves only
// through item completion and the cancel endpoint.
export function UpdateChecklistInstanceForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateChecklistInstanceFormProps) {
  const updateSchema = useMemo(
    () => createUpdateChecklistInstanceFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<
    UpdateChecklistInstanceFormInput,
    unknown,
    UpdateChecklistInstanceFormValues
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
          name="dueDate"
          type="date"
          copy={copy.dueDate}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="notes"
          copy={copy.notes}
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
