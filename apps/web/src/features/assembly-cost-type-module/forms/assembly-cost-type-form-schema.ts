import { z } from "@avuny/zod"
import {
  ASSEMBLY_COST_KINDS,
  ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH,
  ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH,
  ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH,
} from "@avuny/contracts"

import { toMinorUnits } from "../lib"
import type {
  CreateAssemblyCostTypeInput,
  UpdateAssemblyCostTypeInput,
} from "../types"

/**
 * Already-translated validation messages for the assembly-cost-type form,
 * built by the container from the `assembly-cost-type` namespace
 * (`validation.*`) and passed into the schema factory (#1176, #1788). The
 * schema takes only strings: no `t()`, no locale branch, and no code naming
 * any locale.
 */
export type AssemblyCostTypeFormValidation = {
  nameRequired: string
}

/**
 * One schema for both forms. The rate stays the decimal string the user typed;
 * conversion to minor units happens in the `to*Input` helpers because the
 * decimal places depend on the organization currency.
 */
export function createAssemblyCostTypeFormSchema(
  validation: AssemblyCostTypeFormValidation
) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, validation.nameRequired)
      .max(ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH),
    kind: z.enum(ASSEMBLY_COST_KINDS),
    /** Empty means "no expense account". */
    expenseAccountId: z.string(),
    /** Empty means "no default rate". */
    rate: z.string().trim(),
    unitLabel: z.string().trim().max(ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH),
    notes: z.string().trim().max(ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH),
  })
}

export type AssemblyCostTypeFormInput = z.input<
  ReturnType<typeof createAssemblyCostTypeFormSchema>
>
export type AssemblyCostTypeFormValues = z.output<
  ReturnType<typeof createAssemblyCostTypeFormSchema>
>

export function getCreateAssemblyCostTypeDefaults(): AssemblyCostTypeFormInput {
  return {
    name: "",
    kind: "LABOR",
    expenseAccountId: "",
    rate: "",
    unitLabel: "",
    notes: "",
  }
}

function rateToMinor(
  rate: string,
  digits: number
): { rateMinor: string | null } | { invalid: true } {
  if (rate === "") return { rateMinor: null }
  const minor = toMinorUnits(rate, digits)
  if (minor === null) return { invalid: true }
  return { rateMinor: minor }
}

export function toCreateAssemblyCostTypeInput(
  values: AssemblyCostTypeFormValues,
  digits: number
): CreateAssemblyCostTypeInput | { invalid: true } {
  const rate = rateToMinor(values.rate, digits)
  if ("invalid" in rate) return rate
  return {
    name: values.name,
    kind: values.kind,
    defaultRateMinor: rate.rateMinor,
    unitLabel: values.unitLabel || null,
    notes: values.notes || null,
    expenseAccountId: values.expenseAccountId || null,
  }
}

export function toUpdateAssemblyCostTypeInput(
  values: AssemblyCostTypeFormValues,
  digits: number
): UpdateAssemblyCostTypeInput | { invalid: true } {
  const rate = rateToMinor(values.rate, digits)
  if ("invalid" in rate) return rate
  return {
    name: values.name,
    kind: values.kind,
    defaultRateMinor: rate.rateMinor,
    unitLabel: values.unitLabel || null,
    notes: values.notes || null,
    expenseAccountId: values.expenseAccountId || null,
  }
}
