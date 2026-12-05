import { z } from "@avuny/zod"

import type { CreateProfileChangeRequestInput } from "../types.js"
import { PROFILE_CHANGE_FIELDS } from "../types.js"

// The field list is contracts `SELF_SERVICE_PROFILE_CHANGE_FIELDS`
// (D-SS-6 — a proposal for Bot-001/Khaled to confirm), via the single
// `PROFILE_CHANGE_FIELDS` in `../types.js`. The proposed value is a
// free string, 1–500 chars; the server validates it against the field.
// No salary, position or pay field is ever offered here.
export const CreateProfileChangeRequestFormSchema = z.object({
  field: z.enum(PROFILE_CHANGE_FIELDS),
  proposedValue: z.string().trim().min(1).max(500),
})

/** What the form holds: text inputs are always strings, "" means "not set". */
export type ProfileChangeRequestFormInput = z.input<
  typeof CreateProfileChangeRequestFormSchema
>

export type ProfileChangeRequestFormValues = z.output<
  typeof CreateProfileChangeRequestFormSchema
>

export function toCreateProfileChangeRequestInput(
  values: ProfileChangeRequestFormValues,
): CreateProfileChangeRequestInput {
  return {
    field: values.field,
    proposedValue: values.proposedValue,
  }
}

export function getCreateProfileChangeRequestDefaults(): ProfileChangeRequestFormInput {
  return {
    field: "firstNameEn",
    proposedValue: "",
  }
}
