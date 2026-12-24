/**
 * Validation copy for form fields (#1548).
 *
 * The contract schemas are zod, and zod's `issue.message` is developer copy — "Too small: expected
 * string to have >=1 characters", "Invalid UUID", "Too small: expected array to have >=1 items".
 * Rendering it puts that sentence in front of the person filling the form, in both languages, which
 * is the defect #1548 describes. This module is the one place an issue becomes product words, so a
 * form cannot leak the raw string by forgetting a branch of its own.
 *
 * The map is supplied by the container, not read from `t` here: the forms in this app are pure and
 * receive their copy as props (see `CreateInvitationForm`'s "no i18n" contract). `useValidationMessages`
 * builds the map for the containers.
 */

/** The issue codes the contract schemas actually produce, and the copy key each one uses. */
export const VALIDATION_COPY_KEYS = {
  too_small: "validation.tooSmall",
  too_big: "validation.tooBig",
  invalid_type: "validation.required",
  invalid_string: "validation.invalid",
  invalid_format: "validation.invalid",
  invalid_date: "validation.invalid",
  invalid_enum_value: "validation.invalidOption",
  invalid_value: "validation.invalidOption",
  unrecognized_keys: "validation.invalid",
  custom: "validation.invalid",
} as const satisfies Record<string, string>

/** Localized copy per zod issue code, plus the sentence used when a code has no entry. */
export type ValidationMessageMap = Partial<Record<string, string>> & {
  default?: string
}

/**
 * The last resort when no map reaches the resolver at all. It is deliberately not the issue's own
 * message: that string is the leak this module exists to stop, so falling back to it would put the
 * defect back on the one path nobody tested.
 */
const FALLBACK = "This value is not valid."

/** Product copy for one validation issue: the code's sentence, else the generic one. */
export function validationMessage(
  issue: { code?: string; message?: string },
  messages?: ValidationMessageMap
): string {
  const byCode = issue.code ? messages?.[issue.code] : undefined
  return byCode ?? messages?.default ?? FALLBACK
}
