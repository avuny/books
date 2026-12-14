import { z } from "@avuny/zod"
import { UnitDtoSchema } from "../unit/schemas.js"
import { UnitConversionFactorSchema } from "../unit-collection/schemas.js"
import {
  UNIT_CONVERSION_LIST_DEFAULT_PAGE_SIZE,
  UNIT_CONVERSION_LIST_MAX_PAGE_SIZE,
  UNIT_CONVERSION_SEARCH_MAX_LENGTH,
} from "./constants.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()

/** "1 fromUnit = factor toUnit". Same unit type only; the reverse direction is 1 / factor. */
export const CreateUnitConversionSchema = z.object({
  fromUnitId: id,
  toUnitId: id,
  factor: UnitConversionFactorSchema,
  isActive: z.boolean().default(true),
})
export type CreateUnitConversionInput = z.infer<typeof CreateUnitConversionSchema>

/** The two units of a rule never change; delete it and create another instead. */
export const UpdateUnitConversionSchema = z
  .object({
    factor: UnitConversionFactorSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.factor !== undefined || v.isActive !== undefined, {
    message: "Nothing to update",
  })
export type UpdateUnitConversionInput = z.infer<typeof UpdateUnitConversionSchema>

export const UnitConversionDtoSchema = z.object({
  id,
  orgId: id,
  fromUnit: UnitDtoSchema,
  toUnit: UnitDtoSchema,
  factor: z.string(),
  isActive: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type UnitConversionDto = z.infer<typeof UnitConversionDtoSchema>

export const UnitConversionOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(UNIT_CONVERSION_LIST_MAX_PAGE_SIZE)
    .default(UNIT_CONVERSION_LIST_DEFAULT_PAGE_SIZE),
  search: z.string().trim().max(UNIT_CONVERSION_SEARCH_MAX_LENGTH).optional(),
  unitId: id.optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
})
export type UnitConversionOffsetListQuery = z.infer<typeof UnitConversionOffsetListQuerySchema>

export const UnitConversionOffsetListResponseSchema = z.object({
  items: z.array(UnitConversionDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type UnitConversionOffsetListResponse = z.infer<
  typeof UnitConversionOffsetListResponseSchema
>

/** Direct lookup between two units: the stored rule or its inverse, never a chain. */
export const UnitConversionLookupQuerySchema = z.object({
  fromUnitId: id,
  toUnitId: id,
})
export type UnitConversionLookupQuery = z.infer<typeof UnitConversionLookupQuerySchema>

export const UnitConversionLookupResponseSchema = z.object({
  fromUnitId: id,
  toUnitId: id,
  /** "1 fromUnit = factor toUnit", or null when there is no active direct rule. */
  factor: z.string().nullable(),
  /** True when the factor is the inverse (1 / stored factor) of the stored rule. */
  inverse: z.boolean(),
})
export type UnitConversionLookupResponse = z.infer<typeof UnitConversionLookupResponseSchema>

export const DeleteUnitConversionResponseSchema = z.object({ id })
export type DeleteUnitConversionResponse = z.infer<typeof DeleteUnitConversionResponseSchema>
