import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  FormShell,
  InputField,
  SubmitButton,
  TextareaField,
} from "@workspace/ui/blocks/form"

import {
  OfferFormSchema,
  type OfferFormInput,
  type OfferFormValues,
} from "./offer-form-schema.js"
import type { OfferFormCopy } from "./offer-form-types.js"

export type OfferFormProps = {
  copy: OfferFormCopy
  defaultValues: OfferFormInput
  onSubmit: (values: OfferFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
// Terms are sensitive (D-REC-4): this form renders only where the caller
// holds read_sensitive:hr-offer, enforced by the server.
export function OfferForm({
  copy,
  defaultValues,
  onSubmit,
  isPending,
  errorMessage,
}: OfferFormProps) {
  const form = useForm<OfferFormInput, unknown, OfferFormValues>({
    resolver: zodResolver(OfferFormSchema),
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
          name="salaryAmount"
          type="number"
          copy={copy.salaryAmount}
          disabled={isPending}
          placeholder={copy.salaryAmount.placeholder}
        />
        <InputField
          control={form.control}
          name="salaryCurrency"
          copy={copy.salaryCurrency}
          disabled={isPending}
          placeholder={copy.salaryCurrency.placeholder}
        />
        <InputField
          control={form.control}
          name="startDate"
          type="date"
          copy={copy.startDate}
          disabled={isPending}
          placeholder={copy.startDate.placeholder}
        />
        <TextareaField
          control={form.control}
          name="termsNote"
          copy={copy.termsNote}
          disabled={isPending}
          placeholder={copy.termsNote.placeholder}
        />
        <InputField
          control={form.control}
          name="expiresAt"
          type="datetime-local"
          copy={copy.expiresAt}
          disabled={isPending}
          placeholder={copy.expiresAt.placeholder}
        />
        <SubmitButton pending={isPending}>
          {isPending ? copy.submitting : copy.submit}
        </SubmitButton>
      </form>
    </FormShell>
  )
}
