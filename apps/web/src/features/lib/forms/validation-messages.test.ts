import { describe, expect, it } from "vitest"

import {
  VALIDATION_COPY_KEYS,
  validationMessage,
  type ValidationMessageMap,
} from "./validation-messages"

const messages: ValidationMessageMap = {
  too_small: "Enter at least the required number of characters.",
  invalid_string: "Enter a valid value.",
  default: "This value is not valid.",
}

describe("validationMessage", () => {
  it("uses the sentence for the issue code", () => {
    expect(
      validationMessage(
        { code: "too_small", message: "Too small: expected string" },
        messages
      )
    ).toBe("Enter at least the required number of characters.")
  })

  it("falls back to the generic sentence for a code with no entry", () => {
    expect(validationMessage({ code: "invalid_union" }, messages)).toBe(
      "This value is not valid."
    )
  })

  it("never renders the issue's own message, which is developer copy", () => {
    const raw = "Too small: expected string to have >=1 characters"
    expect(validationMessage({ code: "too_small", message: raw }, {})).not.toBe(
      raw
    )
    expect(
      validationMessage({ code: "invalid_union", message: raw }, messages)
    ).not.toBe(raw)
    expect(validationMessage({ code: "custom", message: raw })).not.toBe(raw)
  })

  it("has an entry for every code the contract schemas are known to produce", () => {
    // A complete map, the way `useValidationMessages` builds it: every keyed code gets its own
    // sentence, so none of them can silently fall through to the generic one.
    const full: ValidationMessageMap = { default: "This value is not valid." }
    for (const [code, key] of Object.entries(VALIDATION_COPY_KEYS))
      full[code] = `copy:${key}`

    for (const code of [
      "too_small",
      "too_big",
      "invalid_type",
      "invalid_string",
      "invalid_format",
      "invalid_date",
      "invalid_enum_value",
      "invalid_value",
      "custom",
    ]) {
      expect(VALIDATION_COPY_KEYS).toHaveProperty(code)
      expect(validationMessage({ code }, full)).toBe(
        `copy:${VALIDATION_COPY_KEYS[code as keyof typeof VALIDATION_COPY_KEYS]}`
      )
    }
  })
})
