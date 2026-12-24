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
  createUpdateEmployeeFormSchema,
  type EmployeeFormInput,
  type EmployeeFormValues,
} from "./employee-form-schema.js"
import type { EmployeeFormCopy } from "./employee-form-types.js"

export type EmployeeFormProps = {
  copy: EmployeeFormCopy
  defaultValues: EmployeeFormInput
  managerSource: AsyncOptionsSource
  managerCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected manager, so their name shows before the list loads. */
  managerInitialOption?: ComboboxOption | null
  /** Org-structure pickers (#2046): the three id fields are chosen, never typed. */
  departmentSource: AsyncOptionsSource
  positionSource: AsyncOptionsSource
  branchSource: AsyncOptionsSource
  /** Strings for the loading, empty and error states of those three lists. */
  orgStructureCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected department, position and branch. */
  departmentInitialOption?: ComboboxOption | null
  positionInitialOption?: ComboboxOption | null
  branchInitialOption?: ComboboxOption | null
  onSubmit: (values: EmployeeFormValues) => void
  isPending: boolean
  /**
   * The caller lacks `read_sensitive:employee`: the national-id and
   * birth-date fields are locked (lock label, disabled) and the container
   * strips them from the submitted payload so a masked value is never
   * cleared by an edit.
   */
  sensitiveLocked: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function EmployeeForm({
  copy,
  defaultValues,
  managerSource,
  managerCombobox,
  managerInitialOption,
  departmentSource,
  positionSource,
  branchSource,
  orgStructureCombobox,
  departmentInitialOption,
  positionInitialOption,
  branchInitialOption,
  onSubmit,
  isPending,
  sensitiveLocked,
  errorMessage,
}: EmployeeFormProps) {
  const schema = useMemo(
    () => createUpdateEmployeeFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<EmployeeFormInput, unknown, EmployeeFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  })

  const nationalIdCopy = sensitiveLocked
    ? { ...copy.nationalId, placeholder: copy.maskedLabel }
    : copy.nationalId
  const birthDateCopy = sensitiveLocked
    ? { ...copy.birthDate, placeholder: copy.maskedLabel }
    : copy.birthDate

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
          name="firstNameEn"
          copy={copy.firstNameEn}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="lastNameEn"
          copy={copy.lastNameEn}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="firstNameAr"
          copy={copy.firstNameAr}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="lastNameAr"
          copy={copy.lastNameAr}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <AsyncComboboxField
          control={form.control}
          name="managerId"
          copy={copy.manager}
          comboboxCopy={managerCombobox}
          source={managerSource}
          initialOption={managerInitialOption}
          disabled={isPending}
          placeholder={copy.manager.placeholder}
        />
        <InputField
          control={form.control}
          name="nationalId"
          copy={nationalIdCopy}
          type="text"
          autoComplete="off"
          disabled={isPending || sensitiveLocked}
        />
        <InputField
          control={form.control}
          name="birthDate"
          copy={birthDateCopy}
          type="date"
          autoComplete="off"
          disabled={isPending || sensitiveLocked}
        />
        <InputField
          control={form.control}
          name="hireDate"
          copy={copy.hireDate}
          type="date"
          autoComplete="off"
          disabled={isPending}
        />
        <AsyncComboboxField
          control={form.control}
          name="departmentId"
          copy={copy.departmentId}
          comboboxCopy={orgStructureCombobox}
          source={departmentSource}
          initialOption={departmentInitialOption}
          disabled={isPending}
          placeholder={copy.departmentId.placeholder}
        />
        <AsyncComboboxField
          control={form.control}
          name="positionId"
          copy={copy.positionId}
          comboboxCopy={orgStructureCombobox}
          source={positionSource}
          initialOption={positionInitialOption}
          disabled={isPending}
          placeholder={copy.positionId.placeholder}
        />
        <AsyncComboboxField
          control={form.control}
          name="branchId"
          copy={copy.branchId}
          comboboxCopy={orgStructureCombobox}
          source={branchSource}
          initialOption={branchInitialOption}
          disabled={isPending}
          placeholder={copy.branchId.placeholder}
        />
        {copy.status ? (
          <SelectField
            control={form.control}
            name="status"
            copy={copy.status}
            options={copy.status.options}
            disabled={isPending}
          />
        ) : null}
        <SubmitButton
          className="w-full"
          loading={isPending}
          label={copy.submitLabel}
          loadingLabel={copy.submittingLabel}
        />
      </form>
    </FormShell>
  )
}
