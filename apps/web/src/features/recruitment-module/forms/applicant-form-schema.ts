import { z } from "@avuny/zod"

import { APPLICANT_SOURCES } from "../types.js"
import type {
  CreateApplicantInput,
  UpdateApplicantInput,
} from "../types.js"

export const ApplicantFormSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  source: z.enum(APPLICANT_SOURCES).nullable().optional(),
})

export type ApplicantFormInput = z.input<typeof ApplicantFormSchema>
export type ApplicantFormValues = z.output<typeof ApplicantFormSchema>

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
  values: ApplicantFormValues,
): CreateApplicantInput {
  return {
    fullName: values.fullName,
    email: values.email ?? null,
    phone: values.phone ?? null,
    source: values.source ?? null,
  }
}

export function toUpdateApplicantInput(
  values: ApplicantFormValues,
): UpdateApplicantInput {
  return {
    fullName: values.fullName,
    email: values.email ?? null,
    phone: values.phone ?? null,
    source: values.source ?? null,
  }
}
