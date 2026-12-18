import { z } from "@avuny/zod"
import {
  LEAD_COMPANY_NAME_MAX_LENGTH,
  LEAD_CONTACT_NAME_MAX_LENGTH,
  LEAD_CONTACT_NAME_MIN_LENGTH,
  LEAD_EMAIL_MAX_LENGTH,
  LEAD_PHONE_MAX_LENGTH,
  LEAD_PHONE_MIN_DIGITS,
  LEAD_SOURCES,
} from "@avuny/contracts/lead"

import type { CreateLeadInput, LeadDto, UpdateLeadInput } from "../types.js"

// Same bounds and rules as the contract schemas
// (`CreateLeadSchema` in `@avuny/contracts/lead` is the source of truth);
// this form schema only adds what a form needs: text inputs are always
// strings, and a blank optional field means "not set" (sent as null, or
// omitted for the source).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^[\d\s+()./-]+$/

/**
 * Already-translated validation messages for the lead forms, built by the
 * containers from the `crm` namespace (`copy.validation.*`, the lead
 * locale files) and passed in here. The schema takes only strings: no
 * `t()`, no locale branch, and no code naming any locale.
 *
 * English values are byte-identical to what the form showed before this
 * change (the email/phone literals, and zod's own defaults for the uuid
 * and length checks); only the Arabic values are new. The length
 * messages bake in the contract bounds (LEAD_* constants in
 * `@avuny/contracts/lead`), so changing a bound means updating these
 * strings in both locale files. Deliberately without an explicit
 * message: the source enum default (fixed options with a valid blank
 * default) and `invalid_type` for string fields (react-hook-form only
 * writes strings for text inputs), so those issues cannot surface in
 * the app.
 */
export type LeadFormValidationStrings = {
  invalidId: string
  contactNameRequired: string
  contactNameTooLong: string
  companyNameTooLong: string
  emailInvalid: string
  emailTooLong: string
  phoneInvalid: string
  phoneTooLong: string
}

export function createLeadFormSchema(validation: LeadFormValidationStrings) {
  return z.object({
    ownerId: z.string().uuid(validation.invalidId),
    contactName: z
      .string()
      .trim()
      .min(LEAD_CONTACT_NAME_MIN_LENGTH, validation.contactNameRequired)
      .max(LEAD_CONTACT_NAME_MAX_LENGTH, validation.contactNameTooLong),
    companyName: z
      .string()
      .trim()
      .max(LEAD_COMPANY_NAME_MAX_LENGTH, validation.companyNameTooLong)
      .transform((value) => (value === "" ? null : value)),
    email: z
      .string()
      .trim()
      .max(LEAD_EMAIL_MAX_LENGTH, validation.emailTooLong)
      .refine(
        (value) => value === "" || EMAIL_PATTERN.test(value),
        validation.emailInvalid
      )
      .transform((value) => (value === "" ? null : value)),
    phone: z
      .string()
      .trim()
      .max(LEAD_PHONE_MAX_LENGTH, validation.phoneTooLong)
      .refine(
        (value) =>
          value === "" ||
          (PHONE_PATTERN.test(value) &&
            (value.match(/\d/g) ?? []).length >= LEAD_PHONE_MIN_DIGITS),
        validation.phoneInvalid
      )
      .transform((value) => (value === "" ? null : value)),
    source: z
      .union([z.enum(LEAD_SOURCES), z.literal("")])
      .optional()
      .transform((value) =>
        value === "" || value === undefined ? undefined : value
      ),
    // First-touch attribution (CAM-R2): an optional campaign picked at
    // creation. The picker only offers DRAFT / ACTIVE campaigns; the update
    // form never renders this field, and the service rejects campaign_id on
    // update — so a value here can only come from the create form.
    campaignId: z
      .union([z.string().uuid(validation.invalidId), z.literal("")])
      .optional()
      .transform((value) =>
        value === "" || value === undefined ? undefined : value
      ),
  })
}

/** What the form holds: text inputs are always strings, "" means "not set". */
export type LeadFormInput = z.input<ReturnType<typeof createLeadFormSchema>>

export type LeadFormValues = z.output<ReturnType<typeof createLeadFormSchema>>

/** The validated form output is already a create input. */
export function toCreateLeadInput(values: LeadFormValues): CreateLeadInput {
  return values
}

/**
 * The validated form output as an update input. `campaignId` is stripped:
 * first-touch attribution is set at creation only, and the service rejects
 * `campaign_id` on update (CAM-R2).
 */
export function toUpdateLeadInput(values: LeadFormValues): UpdateLeadInput {
  return {
    ownerId: values.ownerId,
    contactName: values.contactName,
    companyName: values.companyName,
    email: values.email,
    phone: values.phone,
    source: values.source,
  }
}

export function getCreateLeadDefaults(
  defaultOwnerId?: string | null
): LeadFormInput {
  return {
    ownerId: defaultOwnerId ?? "",
    contactName: "",
    companyName: "",
    email: "",
    phone: "",
    source: "",
    campaignId: "",
  }
}

export function getUpdateLeadDefaults(lead: LeadDto): LeadFormInput {
  return {
    ownerId: lead.ownerId,
    contactName: lead.contactName,
    companyName: lead.companyName ?? "",
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    source: lead.source ?? "",
    campaignId: "",
  }
}
