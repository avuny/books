import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm } from "react-hook-form"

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
  Field,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  GoalFormSchema,
  UpdateGoalFormSchema,
  type GoalFormInput,
  type GoalFormValues,
  type UpdateGoalFormInput,
  type UpdateGoalFormValues,
} from "./goal-form-schema.js"
import type {
  GoalFormCopy,
  UpdateGoalFormCopy,
} from "./goal-form-types.js"

export type GoalFormProps = {
  copy: GoalFormCopy
  defaultValues: GoalFormInput
  cycleSource: AsyncOptionsSource
  cycleCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected cycle, so its name shows before the list loads. */
  cycleInitialOption?: ComboboxOption | null
  onSubmit: (values: GoalFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function GoalForm({
  copy,
  defaultValues,
  cycleSource,
  cycleCombobox,
  cycleInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: GoalFormProps) {
  const form = useForm<GoalFormInput, unknown, GoalFormValues>({
    resolver: zodResolver(GoalFormSchema),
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
          initialOption={cycleInitialOption}
          disabled={isPending}
          placeholder={copy.cycle.placeholder}
        />
        <InputField
          control={form.control}
          name="employeeId"
          copy={copy.employee}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="title"
          copy={copy.titleField}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="target"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{copy.target.label}</FieldLabel>
              <Textarea
                {...field}
                id={field.name}
                value={field.value ?? ""}
                placeholder={copy.target.placeholder}
                disabled={isPending}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <InputField
          control={form.control}
          name="weightBps"
          type="number"
          inputMode="numeric"
          copy={copy.weightBps}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="dueDate"
          type="date"
          copy={copy.dueDate}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="progress"
          type="number"
          inputMode="numeric"
          copy={copy.progress}
          disabled={isPending}
        />
        <SubmitButton loading={isPending} label={copy.submit} loadingLabel={copy.submitting} />
      </form>
    </FormShell>
  )
}

export type UpdateGoalFormProps = {
  copy: UpdateGoalFormCopy
  defaultValues: UpdateGoalFormInput
  cycleSource: AsyncOptionsSource
  cycleCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected cycle, so its name shows before the list loads. */
  cycleInitialOption?: ComboboxOption | null
  onSubmit: (values: UpdateGoalFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Status moves through PATCH (D-PERF-17); the select offers only the
// legal targets from the current status, and CLOSED is never offered
// (it is reached through the close endpoint only).
export function UpdateGoalForm({
  copy,
  defaultValues,
  cycleSource,
  cycleCombobox,
  cycleInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateGoalFormProps) {
  const form = useForm<UpdateGoalFormInput, unknown, UpdateGoalFormValues>({
    resolver: zodResolver(UpdateGoalFormSchema),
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
          initialOption={cycleInitialOption}
          disabled={isPending}
          placeholder={copy.cycle.placeholder}
        />
        <InputField
          control={form.control}
          name="title"
          copy={copy.titleField}
          disabled={isPending}
        />
        <Controller
          control={form.control}
          name="target"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{copy.target.label}</FieldLabel>
              <Textarea
                {...field}
                id={field.name}
                value={field.value ?? ""}
                placeholder={copy.target.placeholder}
                disabled={isPending}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <InputField
          control={form.control}
          name="weightBps"
          type="number"
          inputMode="numeric"
          copy={copy.weightBps}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="dueDate"
          type="date"
          copy={copy.dueDate}
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="progress"
          type="number"
          inputMode="numeric"
          copy={copy.progress}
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
        <SubmitButton loading={isPending} label={copy.submit} loadingLabel={copy.submitting} />
      </form>
    </FormShell>
  )
}
