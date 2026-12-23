import { useMemo } from "react"
import { useForm } from "react-hook-form"
import { AcceptMyInvitationSchema } from "@avuny/contracts"

import { InputField, SubmitButton } from "@workspace/ui/blocks/form"

import { createPreparedResolver } from "../lib"
import type { ValidationMessageMap } from "@/features/lib/forms/validation-messages"
import type { AcceptMyInvitationInput } from "../types"
import type { AcceptInvitationFormCopy } from "./invitation-form-types"
import {
  toAcceptInvitationInput,
  type AcceptInvitationFormValues,
} from "./invitation-form-values"

type AcceptInvitationFormProps = {
  copy: AcceptInvitationFormCopy
  /** Ask for a username: optional handle for this person. */
  showUsername?: boolean
  onSubmit: (values: AcceptMyInvitationInput) => void
  isPending: boolean
  /** Already localized. Shown above the button. */
  errorMessage?: string | null
  /** Already localized validation sentences, keyed by zod issue code (#1548). */
  validationMessages?: ValidationMessageMap
}

// UI + validation only. The caller supplies the heading and decides what happens next.
export function AcceptInvitationForm({
  copy,
  showUsername = false,
  onSubmit,
  isPending,
  errorMessage,
  validationMessages,
}: AcceptInvitationFormProps) {
  // Validates the contract schema on the blank-cleaned values (see the resolver).
  const resolver = useMemo(
    () =>
      createPreparedResolver<
        AcceptInvitationFormValues,
        AcceptMyInvitationInput
      >(AcceptMyInvitationSchema, toAcceptInvitationInput, validationMessages),
    [validationMessages]
  )

  const form = useForm<
    AcceptInvitationFormValues,
    unknown,
    AcceptMyInvitationInput
  >({
    resolver,
    defaultValues: { username: "" },
  })

  return (
    <form
      onSubmit={form.handleSubmit((values) => onSubmit(values))}
      noValidate
      className="space-y-4"
    >
      {showUsername && copy.username ? (
        <InputField
          control={form.control}
          name="username"
          copy={copy.username}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
      ) : null}

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <SubmitButton
        className="w-full"
        loading={isPending}
        label={copy.submitLabel}
        loadingLabel={copy.submittingLabel}
      />
    </form>
  )
}
