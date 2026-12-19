import { z } from "@avuny/zod"
import {
  UNIT_COLLECTION_MAX_UNITS,
  UNIT_COLLECTION_NAME_MAX_LENGTH,
  UnitCollectionUnitInputSchema,
} from "@avuny/contracts"

import type {
  CreateUnitCollectionInput,
  UpdateUnitCollectionInput,
} from "../types"

/**
 * Already-translated validation messages for the unit-collection form, built
 * by the container from the `unit-collection` namespace (`validation.*`) and
 * passed into the schema factory (#1176, #1788). The schema takes only
 * strings: no `t()`, no locale branch, and no code naming any locale.
 */
export type UnitCollectionFormValidation = {
  baseUnitRequired: string
  tooManyUnits: string
}

/**
 * One schema for both forms. On update the base unit is read-only, but it stays in the
 * form values (valid uuid) so the same shape works. An empty name means "generate it"
 * on create and "keep the current one" on update.
 */
export function createUnitCollectionFormSchema(
  validation: UnitCollectionFormValidation
) {
  return z.object({
    name: z.string().trim().max(UNIT_COLLECTION_NAME_MAX_LENGTH),
    baseUnitId: z.string().uuid(validation.baseUnitRequired),
    /** Units besides the base unit; factors are decimal strings, never numbers. */
    units: z
      .array(UnitCollectionUnitInputSchema)
      .max(UNIT_COLLECTION_MAX_UNITS - 1, validation.tooManyUnits),
  })
}

export type UnitCollectionFormInput = z.input<
  ReturnType<typeof createUnitCollectionFormSchema>
>
export type UnitCollectionFormValues = z.output<
  ReturnType<typeof createUnitCollectionFormSchema>
>

export function getCreateUnitCollectionDefaults(): UnitCollectionFormInput {
  return { name: "", baseUnitId: "", units: [] }
}

export function toCreateUnitCollectionInput(
  values: UnitCollectionFormValues
): CreateUnitCollectionInput {
  return {
    baseUnitId: values.baseUnitId,
    ...(values.name ? { name: values.name } : {}),
    units: values.units,
  }
}

/** `units` REPLACES the collection's non-base units on the server. */
export function toUpdateUnitCollectionInput(
  values: UnitCollectionFormValues
): UpdateUnitCollectionInput {
  return {
    ...(values.name ? { name: values.name } : {}),
    units: values.units,
  }
}
