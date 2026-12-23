import { useMemo } from "react"
import { useForm } from "react-hook-form"
import { UpdateOrganizationUserSchema } from "@avuny/contracts"

import { InputField, SubmitButton } from "@workspace/ui/blocks/form"

import { createPreparedResolver } from "../lib"
import type { ValidationMessageMap } from "@/features/lib/forms/validation-messages"
import type { UpdateOrganizationUserInput } from "../types"
import type { EditMemberFormCopy } from "./member-form-types"
import {
  toEditMemberInput,
  type EditMemberFormValues,
} from "./member-form-values"

type EditMemberFormProps = {
  copy: EditMemberFormCopy
  defaultUsername: string
  onSubmit: (values: UpdateOrganizationUserInput) => void
  isPending: boolean
  /** Already localized. Shown above the button. */
  errorMessage?: string | null
  /** Already localized validation sentences, keyed by zod issue code (#1548). */
  validationMessages?: ValidationMessageMap
}

// UI + validation only. The caller supplies the heading and decides what happens next.
export function EditMemberForm({
  copy,
  defaultUsername,
  onSubmit,
  isPending,
  errorMessage,
  validationMessages,
}: EditMemberFormProps) {
  // Validates the contract schema on the blank-cleaned values (see the resolver).
  const resolver = useMemo(
    () =>
      createPreparedResolver<EditMemberFormValues, UpdateOrganizationUserInput>(
        UpdateOrganizationUserSchema,
        toEditMemberInput,
        validationMessages
      ),
    [validationMessages]
  )

  const form = useForm<
    EditMemberFormValues,
    unknown,
    UpdateOrganizationUserInput
  >({
    resolver,
    defaultValues: { username: defaultUsername },
  })

  return (
    <form
      onSubmit={form.handleSubmit((values) => onSubmit(values))}
      noValidate
      className="space-y-4"
    >
      <InputField
        control={form.control}
        name="username"
        copy={copy.username}
        type="text"
        autoComplete="off"
        autoFocus
        disabled={isPending}
      />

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
