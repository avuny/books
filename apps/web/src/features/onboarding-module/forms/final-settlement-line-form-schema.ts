import { z } from "@avuny/zod"
import {
  FINAL_SETTLEMENT_LABEL_MAX_LENGTH,
  FINAL_SETTLEMENT_LABEL_MIN_LENGTH,
  FINAL_SETTLEMENT_LINE_KINDS,
  FINAL_SETTLEMENT_LINE_SOURCE_TYPES,
  FINAL_SETTLEMENT_NOTE_MAX_LENGTH,
} from "@avuny/contracts/onboarding"

import type {
  CreateFinalSettlementLineInput,
  UpdateFinalSettlementLineInput,
} from "../types.js"

/**
 * Already-translated validation messages for the final-settlement-line form,
 * built by the container from the `onboarding` namespace (`validation.*`) and
 * passed into the schema factory (#1176). English values are byte-identical to
 * the literal the form showed before the change.
 */
export type FinalSettlementLineFormValidation = {
  amountIntegerMinorUnits: string
  labelRequired: string
}

// Money travels as a minor-unit string (H2); the sign rule is
// service-enforced (earnings ≥ 0; recoveries/deductions ≤ 0).
const minorUnits = (validation: FinalSettlementLineFormValidation) =>
  z.string().regex(/^-?\d+$/, {
    message: validation.amountIntegerMinorUnits,
  })

export function createFinalSettlementLineFormSchema(
  validation: FinalSettlementLineFormValidation
) {
  const MinorUnitsSchema = minorUnits(validation)
  return z.object({
    kind: z.enum(FINAL_SETTLEMENT_LINE_KINDS),
    sourceType: z.enum(FINAL_SETTLEMENT_LINE_SOURCE_TYPES).optional(),
    // Free text in the form; "" means "no source". The server validates
    // the uuid when one is given.
    sourceId: z.string().trim().nullable().optional(),
    label: z
      .string()
      .trim()
      .min(FINAL_SETTLEMENT_LABEL_MIN_LENGTH, validation.labelRequired)
      .max(FINAL_SETTLEMENT_LABEL_MAX_LENGTH),
    amountMinor: MinorUnitsSchema,
    balanceHalfUnits: z.coerce.number().int().min(0).nullable().optional(),
    isPayable: z.boolean().optional(),
    note: z.string().trim().max(FINAL_SETTLEMENT_NOTE_MAX_LENGTH).nullish(),
    sortOrder: z.coerce.number().int().min(0).optional(),
  })
}

export type FinalSettlementLineFormInput = z.input<
  ReturnType<typeof createFinalSettlementLineFormSchema>
>
export type FinalSettlementLineFormValues = z.output<
  ReturnType<typeof createFinalSettlementLineFormSchema>
>

export function createUpdateFinalSettlementLineFormSchema(
  validation: FinalSettlementLineFormValidation
) {
  const MinorUnitsSchema = minorUnits(validation)
  return z.object({
    label: z
      .string()
      .trim()
      .min(FINAL_SETTLEMENT_LABEL_MIN_LENGTH, validation.labelRequired)
      .max(FINAL_SETTLEMENT_LABEL_MAX_LENGTH)
      .optional(),
    amountMinor: MinorUnitsSchema.optional(),
    balanceHalfUnits: z.coerce.number().int().min(0).nullable().optional(),
    isPayable: z.boolean().optional(),
    note: z
      .string()
      .trim()
      .max(FINAL_SETTLEMENT_NOTE_MAX_LENGTH)
      .nullable()
      .optional(),
  })
}

export type UpdateFinalSettlementLineFormInput = z.input<
  ReturnType<typeof createUpdateFinalSettlementLineFormSchema>
>
export type UpdateFinalSettlementLineFormValues = z.output<
  ReturnType<typeof createUpdateFinalSettlementLineFormSchema>
>

export function getCreateFinalSettlementLineDefaults(): FinalSettlementLineFormInput {
  return {
    kind: "OTHER_EARNING",
    sourceType: "MANUAL",
    sourceId: null,
    label: "",
    amountMinor: "0",
    balanceHalfUnits: null,
    isPayable: true,
    note: null,
    sortOrder: undefined,
  }
}

export function getUpdateFinalSettlementLineDefaults(input: {
  label: string
  // Null when the amount is masked for this reader (no
  // read_sensitive, #464): the update field is optional, so a masked
  // amount stays undefined and submitting the form never overwrites
  // the stored amount with a placeholder.
  amountMinor: string | null
  balanceHalfUnits: number | null
  isPayable: boolean
  note: string | null
}): UpdateFinalSettlementLineFormInput {
  return {
    label: input.label,
    amountMinor: input.amountMinor ?? undefined,
    balanceHalfUnits: input.balanceHalfUnits,
    isPayable: input.isPayable,
    note: input.note,
  }
}

export function toCreateFinalSettlementLineInput(
  values: FinalSettlementLineFormValues
): CreateFinalSettlementLineInput {
  return {
    kind: values.kind,
    sourceType: values.sourceType,
    sourceId: values.sourceId?.trim() ? values.sourceId : null,
    label: values.label,
    amountMinor: values.amountMinor,
    balanceHalfUnits: values.balanceHalfUnits ?? null,
    isPayable: values.isPayable,
    note: values.note ?? null,
    sortOrder: values.sortOrder,
  }
}

export function toUpdateFinalSettlementLineInput(
  values: UpdateFinalSettlementLineFormValues
): UpdateFinalSettlementLineInput {
  return {
    label: values.label,
    amountMinor: values.amountMinor,
    balanceHalfUnits: values.balanceHalfUnits ?? null,
    isPayable: values.isPayable,
    note: values.note ?? null,
  }
}
