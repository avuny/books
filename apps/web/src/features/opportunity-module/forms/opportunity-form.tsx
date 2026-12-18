import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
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
  createOpportunityFormSchema,
  type OpportunityFormInput,
  type OpportunityFormValues,
} from "./opportunity-form-schema.js"
import type { OpportunityFormCopy } from "./opportunity-form-types.js"

export type OpportunityFormProps = {
  copy: OpportunityFormCopy
  defaultValues: OpportunityFormInput
  leadSource: AsyncOptionsSource
  leadCombobox: AsyncComboboxCopy
  ownerSource: AsyncOptionsSource
  ownerCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected lead, so its name shows before the list loads. */
  leadInitialOption?: ComboboxOption | null
  /** Edit forms: the already-selected owner, so its name shows before the list loads. */
  ownerInitialOption?: ComboboxOption | null
  /**
   * Edit mode: the lead is immutable, so its name is shown as read-only
   * text instead of the lead picker. Omitted in create mode.
   */
  leadDisplayName?: string | null
  onSubmit: (values: OpportunityFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function OpportunityForm({
  copy,
  defaultValues,
  leadSource,
  leadCombobox,
  ownerSource,
  ownerCombobox,
  leadInitialOption,
  ownerInitialOption,
  leadDisplayName,
  onSubmit,
  isPending,
  errorMessage,
}: OpportunityFormProps) {
  const schema = useMemo(
    () => createOpportunityFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<OpportunityFormInput, unknown, OpportunityFormValues>({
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
        {leadDisplayName != null ? (
          <div className="space-y-2">
            <p className="text-sm leading-none font-medium text-foreground">
              {copy.lead.label}
            </p>
            <p className="text-sm text-muted-foreground">{leadDisplayName}</p>
          </div>
        ) : (
          <AsyncComboboxField
            control={form.control}
            name="leadId"
            copy={copy.lead}
            comboboxCopy={leadCombobox}
            source={leadSource}
            initialOption={leadInitialOption}
            disabled={isPending}
            placeholder={copy.lead.placeholder}
          />
        )}
        <AsyncComboboxField
          control={form.control}
          name="ownerId"
          copy={copy.owner}
          comboboxCopy={ownerCombobox}
          source={ownerSource}
          initialOption={ownerInitialOption}
          disabled={isPending}
          placeholder={copy.owner.placeholder}
        />
        <InputField
          control={form.control}
          name="title"
          copy={copy.dealTitle}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="amount"
          copy={copy.amount}
          type="text"
          autoComplete="off"
          inputMode="decimal"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="currencyCode"
          copy={copy.currency}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="expectedCloseDate"
          copy={copy.expectedCloseDate}
          type="date"
          autoComplete="off"
          disabled={isPending}
        />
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
