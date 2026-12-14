import { z } from "@avuny/zod"
import {
  OPPORTUNITY_CURRENCY_CODE_LENGTH,
  OPPORTUNITY_CURRENCY_CODE_REGEX,
  OPPORTUNITY_MAX_MINOR_AMOUNT_DIGITS,
  OPPORTUNITY_TITLE_MAX_LENGTH,
  OPPORTUNITY_TITLE_MIN_LENGTH,
} from "@avuny/contracts/opportunity"

import type {
  CreateOpportunityInput,
  OpportunityDto,
  UpdateOpportunityInput,
} from "../types.js"
import { currencyDigits, fromMinorUnits, toMinorUnits } from "../lib/money.js"

// Same bounds and rules as the contract schemas
// (`CreateOpportunitySchema` in `@avuny/contracts/opportunity` is the source
// of truth); this form schema only adds what a form needs: text inputs are
// always strings, the amount is a decimal the user types ("125.50") instead
// of minor units, and a blank expected close date means "not set".

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export const OpportunityFormSchema = z
  .object({
    leadId: z.string().uuid(),
    ownerId: z.string().uuid(),
    title: z
      .string()
      .trim()
      .min(OPPORTUNITY_TITLE_MIN_LENGTH)
      .max(OPPORTUNITY_TITLE_MAX_LENGTH),
    amount: z.string().trim(),
    currencyCode: z
      .string()
      .trim()
      .toUpperCase()
      .length(OPPORTUNITY_CURRENCY_CODE_LENGTH)
      .regex(OPPORTUNITY_CURRENCY_CODE_REGEX, "Invalid currency code"),
    expectedCloseDate: z
      .string()
      .transform((value) => {
        const trimmed = value.trim()
        return trimmed === "" ? null : trimmed
      })
      .pipe(
        z
          .string()
          .regex(DATE_PATTERN, "YYYY-MM-DD")
          .nullable()
          .refine((value) => value === null || isCalendarDate(value))
      ),
  })
  .superRefine((values, ctx) => {
    // The amount is only meaningful against the currency's decimal places.
    if (
      typeof values.amount === "string" &&
      typeof values.currencyCode === "string" &&
      OPPORTUNITY_CURRENCY_CODE_REGEX.test(values.currencyCode)
    ) {
      const minor = toMinorUnits(
        values.amount,
        currencyDigits(values.currencyCode)
      )
      if (
        minor === null ||
        minor.length > OPPORTUNITY_MAX_MINOR_AMOUNT_DIGITS
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["amount"],
          message: "Invalid amount",
        })
      }
    }
  })

/** What the form holds: text inputs are always strings, "" means "not set". */
export type OpportunityFormInput = z.input<typeof OpportunityFormSchema>

export type OpportunityFormValues = z.output<typeof OpportunityFormSchema>

/** The validated form output as a create input (decimal → minor units). */
export function toCreateOpportunityInput(
  values: OpportunityFormValues
): CreateOpportunityInput {
  const amountMinor = toMinorUnits(
    values.amount,
    currencyDigits(values.currencyCode)
  )
  if (amountMinor === null) throw new Error("Invalid amount")
  return {
    leadId: values.leadId,
    ownerId: values.ownerId,
    title: values.title,
    amountMinor,
    currencyCode: values.currencyCode,
    expectedCloseDate: values.expectedCloseDate,
  }
}

/**
 * The validated form output as an update input. The lead is immutable and
 * never sent: `leadId` is deliberately dropped here.
 */
export function toUpdateOpportunityInput(
  values: OpportunityFormValues
): UpdateOpportunityInput {
  const amountMinor = toMinorUnits(
    values.amount,
    currencyDigits(values.currencyCode)
  )
  if (amountMinor === null) throw new Error("Invalid amount")
  return {
    ownerId: values.ownerId,
    title: values.title,
    amountMinor,
    currencyCode: values.currencyCode,
    expectedCloseDate: values.expectedCloseDate,
  }
}

export function getCreateOpportunityDefaults(
  defaultOwnerId?: string | null
): OpportunityFormInput {
  return {
    leadId: "",
    ownerId: defaultOwnerId ?? "",
    title: "",
    amount: "",
    currencyCode: "",
    expectedCloseDate: "",
  }
}

export function getUpdateOpportunityDefaults(
  opportunity: OpportunityDto
): OpportunityFormInput {
  return {
    leadId: opportunity.leadId,
    ownerId: opportunity.ownerId,
    title: opportunity.title,
    amount: fromMinorUnits(
      opportunity.amountMinor,
      currencyDigits(opportunity.currencyCode)
    ),
    currencyCode: opportunity.currencyCode,
    expectedCloseDate: opportunity.expectedCloseDate ?? "",
  }
}
