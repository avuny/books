import { z } from "@avuny/zod"

import type {
  CreateOfferInput,
  UpdateOfferInput,
} from "../types.js"

export const OfferFormSchema = z.object({
  salaryAmount: z.coerce.number().int().min(0).nullable().optional(),
  salaryCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .nullable()
    .optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  termsNote: z.string().max(2000).nullable().optional(),
  expiresAt: z.string().nullable().optional(),
})

export type OfferFormInput = z.input<typeof OfferFormSchema>
export type OfferFormValues = z.output<typeof OfferFormSchema>

export function getCreateOfferDefaults(): OfferFormInput {
  return {
    salaryAmount: null,
    salaryCurrency: null,
    startDate: null,
    termsNote: null,
    expiresAt: null,
  }
}

export function getUpdateOfferDefaults(input: {
  salaryAmount: number | null
  salaryCurrency: string | null
  startDate: string | null
  termsNote: string | null
  expiresAt: string | null
}): OfferFormInput {
  return {
    salaryAmount: input.salaryAmount,
    salaryCurrency: input.salaryCurrency,
    startDate: input.startDate,
    termsNote: input.termsNote,
    expiresAt: input.expiresAt,
  }
}

export function toCreateOfferInput(values: OfferFormValues): CreateOfferInput {
  return {
    salaryAmount: values.salaryAmount ?? null,
    salaryCurrency: values.salaryCurrency ?? null,
    startDate: values.startDate ?? null,
    termsNote: values.termsNote ?? null,
    expiresAt: values.expiresAt ?? null,
  }
}

export function toUpdateOfferInput(values: OfferFormValues): UpdateOfferInput {
  return {
    salaryAmount: values.salaryAmount ?? null,
    salaryCurrency: values.salaryCurrency ?? null,
    startDate: values.startDate ?? null,
    termsNote: values.termsNote ?? null,
    expiresAt: values.expiresAt ?? null,
  }
}
