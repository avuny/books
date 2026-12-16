import { z } from "@avuny/zod"
import {
  CAMPAIGN_CHANNELS,
  CAMPAIGN_MAX_MINOR_COST_DIGITS,
  CAMPAIGN_NAME_MAX_LENGTH,
  CAMPAIGN_NAME_MIN_LENGTH,
} from "@avuny/contracts/campaign"

import type {
  CampaignDto,
  CreateCampaignInput,
  UpdateCampaignInput,
} from "../types.js"

// Same bounds and rules as the contract schemas
// (`CreateCampaignSchema` / `UpdateCampaignSchema` in
// `@avuny/contracts/campaign` are the source of truth); this form schema
// only adds what a form needs: text inputs are always strings, and a blank
// optional field means "not set" (sent as null). Cost and currency travel
// together (CAM-R8): the pairing is checked here as well as by the server.

/**
 * Already-translated validation messages for the campaign forms, built by
 * the containers from the `campaign` namespace (`copy.validation.*`) and
 * passed in here. The schemas take only strings: no `t()`, no locale
 * branch, and no code naming any locale.
 *
 * English values are byte-identical to what the forms showed before this
 * change (explicit literals, and zod's own defaults for the uuid and name
 * length checks); only the Arabic values are new. Deliberately without an
 * explicit message: the channel/kind enum defaults (fixed options with
 * valid defaults) and `invalid_type` for string fields (react-hook-form
 * only writes strings for text inputs), so those issues cannot surface in
 * the app.
 */
export type CampaignFormValidationStrings = {
  invalidId: string
  nameRequired: string
  nameTooLong: string
  dateFormat: string
  costDigits: string
  currencyCode: string
  endBeforeStart: string
  costCurrencyTogether: string
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const COST_PATTERN = new RegExp(`^\\d{1,${CAMPAIGN_MAX_MINOR_COST_DIGITS}}$`)
const CURRENCY_PATTERN = /^[A-Z]{3}$/

const campaignDateField = (validation: CampaignFormValidationStrings) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value === "" || DATE_PATTERN.test(value),
      validation.dateFormat
    )
    .transform((value) => (value === "" ? null : value))

const campaignCostField = (validation: CampaignFormValidationStrings) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value === "" || COST_PATTERN.test(value),
      validation.costDigits
    )
    .transform((value) => (value === "" ? null : value))

const campaignCurrencyField = (validation: CampaignFormValidationStrings) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (value) => value === "" || CURRENCY_PATTERN.test(value),
      validation.currencyCode
    )
    .transform((value) => (value === "" ? null : value))

export function createCampaignFormSchema(
  validation: CampaignFormValidationStrings
) {
  return z
    .object({
      ownerId: z.string().uuid(validation.invalidId),
      name: z
        .string()
        .trim()
        .min(CAMPAIGN_NAME_MIN_LENGTH, validation.nameRequired)
        .max(CAMPAIGN_NAME_MAX_LENGTH, validation.nameTooLong),
      channel: z.enum(CAMPAIGN_CHANNELS),
      startDate: campaignDateField(validation),
      endDate: campaignDateField(validation),
      costMinor: campaignCostField(validation),
      currencyCode: campaignCurrencyField(validation),
    })
    .refine(
      (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
      // A path is required: a root refine error renders nowhere in the
      // form, so the message would never reach the user (#1176 e2e).
      { message: validation.endBeforeStart, path: ["endDate"] }
    )
    .refine((v) => (v.costMinor === null) === (v.currencyCode === null), {
      message: validation.costCurrencyTogether,
      path: ["currencyCode"],
    })
}

/** What the form holds: text inputs are always strings, "" means "not set". */
export type CampaignFormInput = z.input<
  ReturnType<typeof createCampaignFormSchema>
>

export type CampaignFormValues = z.output<
  ReturnType<typeof createCampaignFormSchema>
>

/** The validated form output is already a create input. */
export function toCreateCampaignInput(
  values: CampaignFormValues
): CreateCampaignInput {
  return values
}

/** The validated form output is a full-replacement update input. */
export function toUpdateCampaignInput(
  values: CampaignFormValues
): UpdateCampaignInput {
  return values
}

export function getCreateCampaignDefaults(
  defaultOwnerId?: string | null
): CampaignFormInput {
  return {
    ownerId: defaultOwnerId ?? "",
    name: "",
    channel: "EMAIL",
    startDate: "",
    endDate: "",
    costMinor: "",
    currencyCode: "",
  }
}

export function getUpdateCampaignDefaults(
  campaign: CampaignDto
): CampaignFormInput {
  return {
    ownerId: campaign.ownerId,
    name: campaign.name,
    channel: campaign.channel,
    startDate: campaign.startDate ?? "",
    endDate: campaign.endDate ?? "",
    costMinor: campaign.costMinor ?? "",
    currencyCode: campaign.currencyCode ?? "",
  }
}
