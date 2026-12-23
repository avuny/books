import { describe, expect, it } from "vitest"
import { CreateOrganizationInvitationSchema } from "@avuny/contracts"

import {
  VALIDATION_COPY_KEYS,
  type ValidationMessageMap,
} from "@/features/lib/forms/validation-messages"
import { resources } from "../../../i18n/resources"
import { createPreparedResolver } from "./prepared-resolver"
import {
  toCreateInvitationInput,
  type CreateInvitationFormValues,
} from "../forms/invitation-form-values"

/**
 * #1548: the resolver against the real contract schema and the real copy, in both languages. The
 * unit test beside the resolver proves the mapping in isolation; this one proves the wire — that an
 * empty invite form reports a sentence a person can read, and never zod's own message.
 */
type Locale = "en" | "ar"

const validationCopy = (locale: Locale) =>
  resources[locale].organization.validation as Record<string, string>

const messagesFor = (locale: Locale): ValidationMessageMap => {
  const copy = validationCopy(locale)
  const map: ValidationMessageMap = { default: copy.invalid }
  for (const [code, key] of Object.entries(VALIDATION_COPY_KEYS)) {
    map[code] = copy[key.replace("validation.", "")]
  }
  return map
}

const RAW = /Too small|Too big|expected|Invalid UUID|Invalid input/

const emptyValues: CreateInvitationFormValues = { identifier: "", roleId: "" }

const resolverFor = (locale: Locale) =>
  createPreparedResolver<CreateInvitationFormValues, unknown>(
    CreateOrganizationInvitationSchema,
    toCreateInvitationInput,
    messagesFor(locale)
  )

const options = {} as never

describe.each<Locale>(["en", "ar"])("an empty invite form (%s)", (locale) => {
  it("reports the localized sentence for each empty field", async () => {
    const result = await resolverFor(locale)(emptyValues, undefined, options)
    const copy = validationCopy(locale)
    const sentences = Object.values(copy)

    for (const field of ["identifier", "roleId"]) {
      const message = (result.errors as Record<string, { message: string }>)[
        field
      ]?.message
      expect(message).toBeTruthy()
      expect(sentences).toContain(message)
    }
  })

  it("never renders zod's own message", async () => {
    const result = await resolverFor(locale)(emptyValues, undefined, options)
    for (const error of Object.values(
      result.errors as Record<string, { message: string }>
    )) {
      expect(error.message).not.toMatch(RAW)
    }
  })
})
