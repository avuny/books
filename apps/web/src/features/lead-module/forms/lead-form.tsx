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
  createLeadFormSchema,
  type LeadFormInput,
  type LeadFormValues,
} from "./lead-form-schema.js"
import type { LeadFormCopy } from "./lead-form-types.js"

export type LeadFormProps = {
  copy: LeadFormCopy
  defaultValues: LeadFormInput
  ownerSource: AsyncOptionsSource
  ownerCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected owner, so its name shows before the list loads. */
  ownerInitialOption?: ComboboxOption | null
  /**
   * Create form only: the campaign picker (DRAFT / ACTIVE campaigns).
   * Omitted on edit — the picker is hidden once a Lead has a campaign_id.
   */
  campaignSource?: AsyncOptionsSource
  campaignCombobox?: AsyncComboboxCopy
  onSubmit: (values: LeadFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function LeadForm({
  copy,
  defaultValues,
  ownerSource,
  ownerCombobox,
  ownerInitialOption,
  campaignSource,
  campaignCombobox,
  onSubmit,
  isPending,
  errorMessage,
}: LeadFormProps) {
  const schema = useMemo(
    () => createLeadFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<LeadFormInput, unknown, LeadFormValues>({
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
          name="contactName"
          copy={copy.contactName}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="companyName"
          copy={copy.companyName}
          type="text"
          autoComplete="off"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="email"
          copy={copy.email}
          type="email"
          autoComplete="off"
          inputMode="email"
          disabled={isPending}
        />
        <InputField
          control={form.control}
          name="phone"
          copy={copy.phone}
          type="tel"
          autoComplete="off"
          inputMode="tel"
          disabled={isPending}
        />
        <SelectField
          control={form.control}
          name="source"
          copy={copy.source}
          options={copy.source.options}
          disabled={isPending}
        />
        {campaignSource && campaignCombobox ? (
          <AsyncComboboxField
            control={form.control}
            name="campaignId"
            copy={copy.campaign}
            comboboxCopy={campaignCombobox}
            source={campaignSource}
            disabled={isPending}
            placeholder={copy.campaign.placeholder}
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
