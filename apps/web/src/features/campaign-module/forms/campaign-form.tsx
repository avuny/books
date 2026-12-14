import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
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
  createCampaignFormSchema,
  type CampaignFormInput,
  type CampaignFormValues,
} from "./campaign-form-schema.js"
import type { CampaignFormCopy } from "./campaign-form-types.js"

export type CampaignFormProps = {
  copy: CampaignFormCopy
  defaultValues: CampaignFormInput
  ownerSource: AsyncOptionsSource
  ownerCombobox: AsyncComboboxCopy
  /** Edit forms: the already-selected owner, so its name shows before the list loads. */
  ownerInitialOption?: ComboboxOption | null
  onSubmit: (values: CampaignFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CampaignForm({
  copy,
  defaultValues,
  ownerSource,
  ownerCombobox,
  ownerInitialOption,
  onSubmit,
  isPending,
  errorMessage,
}: CampaignFormProps) {
  const schema = useMemo(
    () => createCampaignFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<CampaignFormInput, unknown, CampaignFormValues>({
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
          name="name"
          copy={copy.name}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <SelectField
          control={form.control}
          name="channel"
          copy={copy.channel}
          options={copy.channel.options}
          disabled={isPending}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="startDate"
            copy={copy.startDate}
            type="date"
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="endDate"
            copy={copy.endDate}
            type="date"
            disabled={isPending}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="costMinor"
            copy={copy.costMinor}
            type="text"
            autoComplete="off"
            inputMode="numeric"
            disabled={isPending}
          />
          <InputField
            control={form.control}
            name="currencyCode"
            copy={copy.currencyCode}
            type="text"
            autoComplete="off"
            disabled={isPending}
          />
        </div>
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
