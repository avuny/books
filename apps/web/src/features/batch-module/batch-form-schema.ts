import { z } from "@avuny/zod"
import {
  BATCH_DATE_REGEX,
  BATCH_NOTES_MAX_LENGTH,
  BATCH_NUMBER_MAX_LENGTH,
  BATCH_NUMBER_MIN_LENGTH,
  SHELF_LIFE_UNITS,
} from "@avuny/contracts"

import type { CreateBatchInput } from "./types"

/** The two rules a batch label can break, in the form's own words. */
export type BatchFormErrors = {
  expiresBeforeManufactured: string
  shelfLifePair: string
}

/** A cleared picker or an untouched text input both mean "not given". */
const blankToNull = (value: unknown) =>
  value === "" || value === undefined ? null : value

/**
 * Form-level schema. Same bounds as the contracts `BatchInputSchema` (same
 * constants); it only adds what a form needs: text inputs are always strings,
 * a cleared date picker is null, and the shelf life is typed into a text input.
 */
export function createBatchFormSchema(errors: BatchFormErrors) {
  return (
    z
      .object({
        number: z
          .string()
          .trim()
          .min(BATCH_NUMBER_MIN_LENGTH)
          .max(BATCH_NUMBER_MAX_LENGTH),
        manufacturedOn: z.preprocess(
          blankToNull,
          z.string().trim().regex(BATCH_DATE_REGEX).nullable()
        ),
        expiresOn: z.preprocess(
          blankToNull,
          z.string().trim().regex(BATCH_DATE_REGEX).nullable()
        ),
        shelfLifeValue: z.preprocess(
          (value) =>
            value === "" || value === undefined || value === null
              ? null
              : Number(value),
          z.number().int().positive().nullable()
        ),
        shelfLifeUnit: z.preprocess(
          blankToNull,
          z.enum(SHELF_LIFE_UNITS).nullable()
        ),
        notes: z.string().trim().max(BATCH_NOTES_MAX_LENGTH),
      })
      // Calendar dates compare correctly as YYYY-MM-DD strings.
      .refine(
        (values) =>
          values.manufacturedOn == null ||
          values.expiresOn == null ||
          values.expiresOn >= values.manufacturedOn,
        { message: errors.expiresBeforeManufactured, path: ["expiresOn"] }
      )
      .refine(
        (values) =>
          (values.shelfLifeValue == null) === (values.shelfLifeUnit == null),
        { message: errors.shelfLifePair, path: ["shelfLifeUnit"] }
      )
  )
}

export type BatchFormSchema = ReturnType<typeof createBatchFormSchema>
export type BatchFormInput = z.input<BatchFormSchema>
export type BatchFormValues = z.output<BatchFormSchema>

export function emptyBatchFormValues(): BatchFormInput {
  return {
    number: "",
    manufacturedOn: "",
    expiresOn: "",
    shelfLifeValue: "",
    shelfLifeUnit: "",
    notes: "",
  }
}

export function toCreateBatchInput(
  values: BatchFormValues,
  itemId: string
): CreateBatchInput {
  return {
    itemId,
    number: values.number,
    manufacturedOn: values.manufacturedOn,
    expiresOn: values.expiresOn,
    notes: values.notes || null,
    shelfLifeValue: values.shelfLifeValue,
    shelfLifeUnit: values.shelfLifeUnit,
  }
}
