import { z } from "@avuny/zod"

import { APPLICANT_SOURCES } from "../types.js"
import type { CreateApplicantInput, UpdateApplicantInput } from "../types.js"

/**
 * Already-translated validation messages for the applicant form, built by the
 * container from the `recruitment` namespace (`validation.*`) and passed into
 * the schema factory (#1176, #1788). The schema takes only strings: no `t()`,
 * no locale branch, and no code naming any locale.
 */
export type ApplicantFormValidation = {
  emailInvalid: string
  fullNameRequired: string
}

export function createApplicantFormSchema(validation: ApplicantFormValidation) {
  return z.object({
    fullName: z.string().trim().min(1, validation.fullNameRequired).max(200),
    email: z
      .string()
      .trim()
      .email({ message: validation.emailInvalid })
      .nullable()
      .optional(),
    phone: z.string().trim().max(50).nullable().optional(),
    source: z.enum(APPLICANT_SOURCES).nullable().optional(),
  })
}

export type ApplicantFormInput = z.input<
  ReturnType<typeof createApplicantFormSchema>
>
export type ApplicantFormValues = z.output<
  ReturnType<typeof createApplicantFormSchema>
>

export function getCreateApplicantDefaults(): ApplicantFormInput {
  return { fullName: "", email: null, phone: null, source: null }
}

export function getUpdateApplicantDefaults(input: {
  fullName: string | null
  email: string | null
  phone: string | null
  source: ApplicantFormValues["source"]
}): ApplicantFormInput {
  return {
    fullName: input.fullName ?? "",
    email: input.email,
    phone: input.phone,
    source: input.source,
  }
}

export function toCreateApplicantInput(
  values: ApplicantFormValues
): CreateApplicantInput {
  return {
    fullName: values.fullName,
    email: values.email ?? null,
    phone: values.phone ?? null,
    source: values.source ?? null,
  }
}

export function toUpdateApplicantInput(
  values: ApplicantFormValues
): UpdateApplicantInput {
  return {
    fullName: values.fullName,
    email: values.email ?? null,
    phone: values.phone ?? null,
    source: values.source ?? null,
  }
}
