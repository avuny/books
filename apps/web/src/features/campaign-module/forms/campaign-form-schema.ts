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
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const COST_PATTERN = new RegExp(`^\\d{1,${CAMPAIGN_MAX_MINOR_COST_DIGITS}}$`)
const CURRENCY_PATTERN = /^[A-Z]{3}$/

const CampaignDateField = z
  .string()
  .trim()
  .refine((value) => value === "" || DATE_PATTERN.test(value), "Use YYYY-MM-DD")
  .transform((value) => (value === "" ? null : value))

const CampaignCostField = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || COST_PATTERN.test(value),
    "Cost must be up to 15 digits"
  )
  .transform((value) => (value === "" ? null : value))

const CampaignCurrencyField = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    (value) => value === "" || CURRENCY_PATTERN.test(value),
    "Currency must be a 3-letter code"
  )
  .transform((value) => (value === "" ? null : value))

export const CreateCampaignFormSchema = z
  .object({
    ownerId: z.string().uuid(),
    name: z
      .string()
      .trim()
      .min(CAMPAIGN_NAME_MIN_LENGTH)
      .max(CAMPAIGN_NAME_MAX_LENGTH),
    channel: z.enum(CAMPAIGN_CHANNELS),
    startDate: CampaignDateField,
    endDate: CampaignDateField,
    costMinor: CampaignCostField,
    currencyCode: CampaignCurrencyField,
  })
  .refine(
    (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
    "End date must be on or after the start date"
  )
  .refine(
    (v) => (v.costMinor === null) === (v.currencyCode === null),
    "Cost and currency must be supplied together"
  )

/** What the form holds: text inputs are always strings, "" means "not set". */
export type CampaignFormInput = z.input<typeof CreateCampaignFormSchema>

export type CampaignFormValues = z.output<typeof CreateCampaignFormSchema>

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
