import { useEffect, useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { z } from "@avuny/zod"

import {
  AsyncComboboxField,
  FormShell,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import type { FieldCopy } from "@workspace/ui/blocks/types"

/** Localized strings for the add-recipient form. */
export type AddRecipientFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: { invalidId: string }
  kind: FieldCopy & {
    options: { value: AddRecipientKind; label: string }[]
  }
  /** Shown when the kind is "lead". */
  leadAddressee: FieldCopy
  /** Shown when the kind is "party". */
  partyAddressee: FieldCopy
  submitLabel: string
  submittingLabel: string
}

export type AddRecipientKind = "lead" | "party"

export function createAddRecipientFormSchema(validation: {
  invalidId: string
}) {
  return z.object({
    kind: z.enum(["lead", "party"]),
    addresseeId: z.string().uuid(validation.invalidId),
  })
}

export type AddRecipientFormValues = z.infer<
  ReturnType<typeof createAddRecipientFormSchema>
>

export type AddRecipientFormProps = {
  copy: AddRecipientFormCopy
  leadSource: AsyncOptionsSource
  partySource: AsyncOptionsSource
  comboboxCopy: AsyncComboboxCopy
  onSubmit: (values: AddRecipientFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function AddRecipientForm({
  copy,
  leadSource,
  partySource,
  comboboxCopy,
  onSubmit,
  isPending,
  errorMessage,
}: AddRecipientFormProps) {
  const schema = useMemo(
    () => createAddRecipientFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<AddRecipientFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { kind: "lead", addresseeId: "" },
  })

  const kind = useWatch({ control: form.control, name: "kind" })

  // Switching kind invalidates the picked addressee: clear it.
  useEffect(() => {
    form.setValue("addresseeId", "", { shouldValidate: false })
  }, [kind, form])

  const source = kind === "lead" ? leadSource : partySource
  const addresseeCopy =
    kind === "lead" ? copy.leadAddressee : copy.partyAddressee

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
        <SelectField
          control={form.control}
          name="kind"
          copy={copy.kind}
          options={copy.kind.options}
          disabled={isPending}
        />
        <AsyncComboboxField
          key={kind}
          control={form.control}
          name="addresseeId"
          copy={addresseeCopy}
          comboboxCopy={comboboxCopy}
          source={source}
          disabled={isPending}
          placeholder={addresseeCopy.placeholder}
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
