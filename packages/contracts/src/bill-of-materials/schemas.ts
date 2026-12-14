import { z } from "@avuny/zod"
import { UNIT_QUANTITY_PATTERN } from "../unit/constants.js"
import {
  ASSEMBLY_MAX_COMPONENTS,
  BOM_CODE_MAX_LENGTH,
  BOM_COST_LINE_DESCRIPTION_MAX_LENGTH,
  BOM_LINE_NOTES_MAX_LENGTH,
  BOM_MAX_COST_LINES,
  BOM_NAME_MAX_LENGTH,
  BOM_NOTES_MAX_LENGTH,
  BOM_SCRAP_PERCENT_PATTERN,
} from "./constants.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()
/** Positive quantity, up to 6 decimals (numeric(18,6)). */
const positiveQty = z
  .string()
  .trim()
  .regex(UNIT_QUANTITY_PATTERN, "Invalid quantity")
  .refine((v) => !/^0+(\.0+)?$/.test(v), "Quantity must be greater than zero")
/** Minor units of the organization currency. */
const minorAmount = z.string().trim().regex(/^\d{1,15}$/, "Invalid amount")
const scrapPercent = z.string().trim().regex(BOM_SCRAP_PERCENT_PATTERN, "Scrap must be 0 to 100 with up to 2 decimals")
const code = z
  .string()
  .trim()
  .min(1)
  .max(BOM_CODE_MAX_LENGTH)
  .regex(/^[A-Za-z0-9_-]+$/, "Code: letters, digits, dash and underscore only")

/* ---------- lines ---------- */

export const BomLineInputSchema = z.object({
  itemId: id,
  unitId: id,
  quantity: positiveQty,
  scrapPercent: scrapPercent.default("0"),
  notes: z.string().trim().max(BOM_LINE_NOTES_MAX_LENGTH).nullish(),
})
export type BomLineInput = z.infer<typeof BomLineInputSchema>

export const BomCostLineInputSchema = z.object({
  costTypeId: id,
  description: z.string().trim().max(BOM_COST_LINE_DESCRIPTION_MAX_LENGTH).nullish(),
  quantity: z.string().trim().regex(UNIT_QUANTITY_PATTERN, "Invalid quantity").nullish(),
  rateMinor: minorAmount.nullish(),
  amountMinor: minorAmount,
  scalesWithQty: z.boolean().default(true),
})
export type BomCostLineInput = z.infer<typeof BomCostLineInputSchema>

/* ---------- header ---------- */

const bomHeaderFields = {
  code,
  name: z.string().trim().min(1).max(BOM_NAME_MAX_LENGTH),
  outputItemId: id,
  outputUnitId: id,
  outputQty: positiveQty,
  notes: z.string().trim().max(BOM_NOTES_MAX_LENGTH).nullish(),
}

/** SPEC R4/R10: at least one component, at most ASSEMBLY_MAX_COMPONENTS, at most BOM_MAX_COST_LINES cost lines. */
export const CreateBomSchema = z.object({
  ...bomHeaderFields,
  isDefault: z.boolean().optional(),
  lines: z.array(BomLineInputSchema).min(1).max(ASSEMBLY_MAX_COMPONENTS),
  costLines: z.array(BomCostLineInputSchema).max(BOM_MAX_COST_LINES).optional(),
})
export type CreateBomInput = z.infer<typeof CreateBomSchema>

/** PATCH: header fields partial; when lines or costLines are present they replace the set (SPEC section 6). */
export const UpdateBomSchema = z
  .object({
    code: code.optional(),
    name: bomHeaderFields.name.optional(),
    outputItemId: id.optional(),
    outputUnitId: id.optional(),
    outputQty: positiveQty.optional(),
    notes: z.string().trim().max(BOM_NOTES_MAX_LENGTH).nullish(),
    lines: z.array(BomLineInputSchema).min(1).max(ASSEMBLY_MAX_COMPONENTS).optional(),
    costLines: z.array(BomCostLineInputSchema).max(BOM_MAX_COST_LINES).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "At least one field must be provided for update")
export type UpdateBomInput = z.infer<typeof UpdateBomSchema>

/* ---------- DTOs ---------- */

export const BomLineDtoSchema = z.object({
  id,
  bomId: id,
  lineNo: z.number().int(),
  itemId: id,
  itemName: z.string().nullable(),
  itemIsActive: z.boolean(),
  unitId: id,
  unitSymbol: z.string().nullable(),
  quantity: z.string(),
  conversionFactorSnapshot: z.string(),
  baseQty: z.string(),
  scrapPercent: z.string(),
  notes: z.string().nullable(),
})
export type BomLineDto = z.infer<typeof BomLineDtoSchema>

export const BomCostLineDtoSchema = z.object({
  id,
  bomId: id,
  lineNo: z.number().int(),
  costTypeId: id,
  costTypeName: z.string().nullable(),
  description: z.string().nullable(),
  quantity: z.string().nullable(),
  rateMinor: z.string().nullable(),
  amountMinor: z.string(),
  scalesWithQty: z.boolean(),
})
export type BomCostLineDto = z.infer<typeof BomCostLineDtoSchema>

export const BomDtoSchema = z.object({
  id,
  code: z.string(),
  name: z.string(),
  outputItemId: id,
  outputItemName: z.string().nullable(),
  outputUnitId: id,
  outputUnitSymbol: z.string().nullable(),
  outputQty: z.string(),
  outputBaseQty: z.string(),
  isDefault: z.boolean(),
  isActive: z.boolean(),
  notes: z.string().nullable(),
  lineCount: z.number().int(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type BomDto = z.infer<typeof BomDtoSchema>

export const BomDetailDtoSchema = BomDtoSchema.extend({
  lines: z.array(BomLineDtoSchema),
  costLines: z.array(BomCostLineDtoSchema),
})
export type BomDetailDto = z.infer<typeof BomDetailDtoSchema>

export const BomListQuerySchema = z.object({
  outputItemId: id.optional(),
  active: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  search: z.string().trim().max(BOM_NAME_MAX_LENGTH).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
})
export type BomListQuery = z.infer<typeof BomListQuerySchema>

export const BomListResponseSchema = z.object({
  items: z.array(BomDtoSchema),
  total: z.number().int(),
})
export type BomListResponse = z.infer<typeof BomListResponseSchema>

/* ---------- estimate ---------- */

export const BomEstimateQuerySchema = z.object({
  qty: positiveQty.optional(),
  unitId: id.optional(),
})
export type BomEstimateQuery = z.infer<typeof BomEstimateQuerySchema>

export const BomEstimateLineSchema = z.object({
  itemId: id,
  itemName: z.string().nullable(),
  unitId: id,
  unitSymbol: z.string().nullable(),
  /** Component quantity per one output unit of the BOM, in the line's own unit. */
  qtyPerOutput: z.string(),
  /** Scaled to the requested output quantity, scrap applied, in the line's own unit. */
  consumedQty: z.string(),
  unitCost: z.string().nullable(),
  /** "item_cost_price" | "last_layer" | "none" */
  costSource: z.enum(["item_cost_price", "last_layer", "none"]),
  lineTotalMinor: z.string().nullable(),
})
export type BomEstimateLine = z.infer<typeof BomEstimateLineSchema>

export const BomEstimateCostLineSchema = z.object({
  costTypeId: id,
  costTypeName: z.string().nullable(),
  description: z.string().nullable(),
  amountMinor: z.string(),
  scalesWithQty: z.boolean(),
  /** amountMinor scaled to the requested quantity (same value when scalesWithQty is false). */
  scaledAmountMinor: z.string(),
})
export type BomEstimateCostLine = z.infer<typeof BomEstimateCostLineSchema>

export const BomEstimateResponseSchema = z.object({
  bomId: id,
  outputQty: z.string(),
  outputUnitId: id,
  outputUnitSymbol: z.string().nullable(),
  lines: z.array(BomEstimateLineSchema),
  costLines: z.array(BomEstimateCostLineSchema),
  componentsTotalMinor: z.string(),
  costsTotalMinor: z.string(),
  totalMinor: z.string(),
  /** Total per one output unit, minor units. */
  perOutputUnitMinor: z.string(),
  currency: z.string(),
  /** Always true: this is an estimate, never the posted cost (SPEC section 6). */
  isEstimate: z.literal(true),
})
export type BomEstimateResponse = z.infer<typeof BomEstimateResponseSchema>

/* ---------- availability ---------- */

export const BomAvailabilityQuerySchema = z.object({
  warehouseId: id,
})
export type BomAvailabilityQuery = z.infer<typeof BomAvailabilityQuerySchema>

export const BomAvailabilityLineSchema = z.object({
  itemId: id,
  itemName: z.string().nullable(),
  /** Needed per one output BASE unit, in the component's base unit, scrap applied. */
  neededPerOutputBaseUnit: z.string(),
  availableBaseQty: z.string(),
  /** Whole output units this line allows (floor of available / needed per output unit). */
  buildableQty: z.string(),
})
export type BomAvailabilityLine = z.infer<typeof BomAvailabilityLineSchema>

export const BomAvailabilityResponseSchema = z.object({
  bomId: id,
  warehouseId: id,
  /** Max whole output units buildable now; "0" when any component is short. */
  maxBuildableQty: z.string(),
  limitingItemId: id.nullable(),
  limitingItemName: z.string().nullable(),
  lines: z.array(BomAvailabilityLineSchema),
})
export type BomAvailabilityResponse = z.infer<typeof BomAvailabilityResponseSchema>

/* ---------- item panels ---------- */

export const ItemBomSummarySchema = z.object({
  id,
  code: z.string(),
  name: z.string(),
  outputItemId: id,
  outputItemName: z.string().nullable(),
  outputQty: z.string(),
  outputUnitId: id,
  isDefault: z.boolean(),
  isActive: z.boolean(),
  lineCount: z.number().int(),
})
export type ItemBomSummary = z.infer<typeof ItemBomSummarySchema>

export const ItemBomsResponseSchema = z.object({ items: z.array(ItemBomSummarySchema) })
export type ItemBomsResponse = z.infer<typeof ItemBomsResponseSchema>
