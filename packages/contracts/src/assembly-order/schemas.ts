import { z } from "@avuny/zod"
import { UNIT_QUANTITY_PATTERN } from "../unit/constants.js"
import {
  ASSEMBLY_BATCH_NUMBER_MAX_LENGTH,
  ASSEMBLY_COMPONENT_NOTES_MAX_LENGTH,
  ASSEMBLY_COST_LINE_DESCRIPTION_MAX_LENGTH,
  ASSEMBLY_MAX_COMPONENT_LINES,
  ASSEMBLY_MAX_COST_LINES,
  ASSEMBLY_ORDER_MODES,
  ASSEMBLY_ORDER_NOTES_MAX_LENGTH,
  ASSEMBLY_ORDER_STATUSES,
  ASSEMBLY_REVERSE_REASON_MAX_LENGTH,
} from "./constants.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()
const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date")
/** Positive quantity, up to 6 decimals (numeric(18,6)). */
const positiveQty = z
  .string()
  .trim()
  .regex(UNIT_QUANTITY_PATTERN, "Invalid quantity")
  .refine((v) => !/^0+(\.0+)?$/.test(v), "Quantity must be greater than zero")
/** Minor units of the organization currency. */
const minorAmount = z.string().trim().regex(/^\d{1,15}$/, "Invalid amount")

/* ---------- lines ---------- */

export const AssemblyComponentInputSchema = z.object({
  itemId: id,
  fromLocationId: id,
  unitId: id,
  /**
   * Omitted means "take the planned quantity from the BOM" (R9): the server scales the BOM line to
   * this order's output quantity. A component without a BOM line must send the quantity.
   */
  quantity: positiveQty.optional(),
  /** Null or absent means the service picks the batches (FEFO for expiry-tracked items, FIFO otherwise). */
  batchId: id.nullish(),
  notes: z.string().trim().max(ASSEMBLY_COMPONENT_NOTES_MAX_LENGTH).nullish(),
})
export type AssemblyComponentInput = z.infer<typeof AssemblyComponentInputSchema>

export const AssemblyOutputInputSchema = z.object({
  itemId: id,
  toLocationId: id,
  unitId: id,
  quantity: positiveQty,
  /** R13: typed batch number for a batch-tracked output; the order number is used when empty. */
  batchNumber: z.string().trim().max(ASSEMBLY_BATCH_NUMBER_MAX_LENGTH).nullish(),
  /** R14: must not be later than the component expiry cap. */
  expiresOn: isoDate.nullish(),
})
export type AssemblyOutputInput = z.infer<typeof AssemblyOutputInputSchema>

export const AssemblyCostLineInputSchema = z.object({
  costTypeId: id,
  description: z.string().trim().max(ASSEMBLY_COST_LINE_DESCRIPTION_MAX_LENGTH).nullish(),
  quantity: z.string().trim().regex(UNIT_QUANTITY_PATTERN, "Invalid quantity").nullish(),
  rateMinor: minorAmount.nullish(),
  amountMinor: minorAmount,
  scalesWithQty: z.boolean().default(false),
})
export type AssemblyCostLineInput = z.infer<typeof AssemblyCostLineInputSchema>

/* ---------- header ---------- */

const orderFields = {
  warehouseId: id,
  assemblyDate: isoDate,
  bomId: id.nullish(),
  notes: z.string().trim().max(ASSEMBLY_ORDER_NOTES_MAX_LENGTH).nullish(),
}

/** SPEC section 6.1: with `bomId` the server scales the BOM lines (R8 to R10). */
export const CreateAssemblyOrderSchema = z.object({
  ...orderFields,
  output: AssemblyOutputInputSchema,
  components: z.array(AssemblyComponentInputSchema).max(ASSEMBLY_MAX_COMPONENT_LINES).optional(),
  costLines: z.array(AssemblyCostLineInputSchema).max(ASSEMBLY_MAX_COST_LINES).optional(),
})
export type CreateAssemblyOrderInput = z.infer<typeof CreateAssemblyOrderSchema>

/** Same body as create, saves nothing (SPEC section 6.1). */
export const PreviewAssemblyOrderSchema = CreateAssemblyOrderSchema
export type PreviewAssemblyOrderInput = z.infer<typeof PreviewAssemblyOrderSchema>

/** PATCH: header fields partial; when components or costLines are present they replace the set. */
export const UpdateAssemblyOrderSchema = z
  .object({
    warehouseId: id.optional(),
    assemblyDate: isoDate.optional(),
    bomId: id.nullish(),
    notes: z.string().trim().max(ASSEMBLY_ORDER_NOTES_MAX_LENGTH).nullish(),
    output: AssemblyOutputInputSchema.optional(),
    components: z.array(AssemblyComponentInputSchema).max(ASSEMBLY_MAX_COMPONENT_LINES).optional(),
    costLines: z.array(AssemblyCostLineInputSchema).max(ASSEMBLY_MAX_COST_LINES).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "At least one field must be provided for update")
export type UpdateAssemblyOrderInput = z.infer<typeof UpdateAssemblyOrderSchema>

export const ReverseAssemblyOrderSchema = z.object({
  reason: z.string().trim().min(1).max(ASSEMBLY_REVERSE_REASON_MAX_LENGTH),
})
export type ReverseAssemblyOrderInput = z.infer<typeof ReverseAssemblyOrderSchema>

/* ---------- DTOs ---------- */

export const AssemblyOrderComponentDtoSchema = z.object({
  id,
  lineNo: z.number().int(),
  itemId: id,
  itemName: z.string().nullable(),
  fromLocationId: id,
  fromLocationName: z.string().nullable(),
  unitId: id,
  unitSymbol: z.string().nullable(),
  quantity: z.string(),
  baseQty: z.string(),
  plannedBaseQty: z.string().nullable(),
  batchId: id.nullable(),
  batchNumber: z.string().nullable(),
  bomLineId: id.nullable(),
  notes: z.string().nullable(),
})
export type AssemblyOrderComponentDto = z.infer<typeof AssemblyOrderComponentDtoSchema>

export const AssemblyOrderOutputDtoSchema = z.object({
  id,
  lineNo: z.number().int(),
  itemId: id,
  itemName: z.string().nullable(),
  toLocationId: id,
  toLocationName: z.string().nullable(),
  unitId: id,
  unitSymbol: z.string().nullable(),
  quantity: z.string(),
  baseQty: z.string(),
  batchNumber: z.string().nullable(),
  expiresOn: z.string().nullable(),
  resultBatchId: id.nullable(),
  resultValueMinor: z.string().nullable(),
})
export type AssemblyOrderOutputDto = z.infer<typeof AssemblyOrderOutputDtoSchema>

export const AssemblyOrderCostLineDtoSchema = z.object({
  id,
  lineNo: z.number().int(),
  costTypeId: id,
  costTypeName: z.string().nullable(),
  description: z.string().nullable(),
  quantity: z.string().nullable(),
  rateMinor: z.string().nullable(),
  amountMinor: z.string(),
  scalesWithQty: z.boolean(),
})
export type AssemblyOrderCostLineDto = z.infer<typeof AssemblyOrderCostLineDtoSchema>

export const AssemblyOrderConsumptionDtoSchema = z.object({
  id,
  componentId: id,
  itemId: id,
  itemName: z.string().nullable(),
  fromLocationId: id,
  batchId: id.nullable(),
  batchNumber: z.string().nullable(),
  baseQty: z.string(),
  valueMinor: z.string(),
})
export type AssemblyOrderConsumptionDto = z.infer<typeof AssemblyOrderConsumptionDtoSchema>

export const AssemblyOrderDtoSchema = z.object({
  id,
  number: z.string(),
  status: z.enum(ASSEMBLY_ORDER_STATUSES),
  mode: z.enum(ASSEMBLY_ORDER_MODES),
  warehouseId: id,
  warehouseName: z.string().nullable(),
  assemblyDate: z.string(),
  bomId: id.nullable(),
  bomCode: z.string().nullable(),
  notes: z.string().nullable(),
  currency: z.string().nullable(),
  materialCostMinor: z.string().nullable(),
  additionalCostMinor: z.string().nullable(),
  totalCostMinor: z.string().nullable(),
  consumeMovementId: id.nullable(),
  produceMovementId: id.nullable(),
  journalEntryId: id.nullable(),
  postedAt: timestamp.nullable(),
  reversedAt: timestamp.nullable(),
  cancelledAt: timestamp.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type AssemblyOrderDto = z.infer<typeof AssemblyOrderDtoSchema>

export const AssemblyOrderDetailDtoSchema = AssemblyOrderDtoSchema.extend({
  components: z.array(AssemblyOrderComponentDtoSchema),
  outputs: z.array(AssemblyOrderOutputDtoSchema),
  costLines: z.array(AssemblyOrderCostLineDtoSchema),
  consumptions: z.array(AssemblyOrderConsumptionDtoSchema),
})
export type AssemblyOrderDetailDto = z.infer<typeof AssemblyOrderDetailDtoSchema>

export const AssemblyOrderListQuerySchema = z.object({
  status: z.enum(ASSEMBLY_ORDER_STATUSES).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  outputItemId: id.optional(),
  warehouseId: id.optional(),
  search: z.string().trim().max(40).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
})
export type AssemblyOrderListQuery = z.infer<typeof AssemblyOrderListQuerySchema>

/**
 * SPEC section 7: the list shows the output item and quantity, which the header alone does not carry.
 * The single output row of each order is joined in; a cancelled or empty draft may have none.
 */
export const AssemblyOrderListRowSchema = AssemblyOrderDtoSchema.extend({
  outputItemId: id.nullable(),
  outputItemName: z.string().nullable(),
  outputQty: z.string().nullable(),
  outputUnitId: id.nullable(),
})
export type AssemblyOrderListRow = z.infer<typeof AssemblyOrderListRowSchema>

export const AssemblyOrderListResponseSchema = z.object({
  items: z.array(AssemblyOrderListRowSchema),
  total: z.number().int(),
})
export type AssemblyOrderListResponse = z.infer<typeof AssemblyOrderListResponseSchema>

/* ---------- trace (SPEC 6.1) ---------- */

/** What went into the produced batch: one row per component batch and location actually consumed. */
export const AssemblyTraceComponentSchema = z.object({
  componentId: id,
  itemId: id,
  itemName: z.string().nullable(),
  fromLocationId: id,
  fromLocationName: z.string().nullable(),
  batchId: id.nullable(),
  batchNumber: z.string().nullable(),
  baseQty: z.string(),
  valueMinor: z.string(),
})
export type AssemblyTraceComponent = z.infer<typeof AssemblyTraceComponentSchema>

export const AssemblyTraceOutputSchema = z.object({
  itemId: id,
  itemName: z.string().nullable(),
  batchId: id.nullable(),
  batchNumber: z.string().nullable(),
  baseQty: z.string(),
  valueMinor: z.string().nullable(),
})
export type AssemblyTraceOutput = z.infer<typeof AssemblyTraceOutputSchema>

export const AssemblyTraceResponseSchema = z.object({
  orderId: id,
  number: z.string(),
  status: z.enum(ASSEMBLY_ORDER_STATUSES),
  assemblyDate: z.string(),
  /** Null until the order is posted. */
  output: AssemblyTraceOutputSchema.nullable(),
  components: z.array(AssemblyTraceComponentSchema),
})
export type AssemblyTraceResponse = z.infer<typeof AssemblyTraceResponseSchema>

/* ---------- preview ---------- */

export const AssemblyPreviewComponentSchema = z.object({
  itemId: id,
  itemName: z.string().nullable(),
  fromLocationId: id,
  unitId: id,
  unitSymbol: z.string().nullable(),
  quantity: z.string(),
  baseQty: z.string(),
  plannedBaseQty: z.string().nullable(),
  availableBaseQty: z.string(),
  /** True when on hand minus reserved covers the line in its location. */
  isAvailable: z.boolean(),
  estimatedUnitCostMinor: z.string().nullable(),
  estimatedValueMinor: z.string().nullable(),
})
export type AssemblyPreviewComponent = z.infer<typeof AssemblyPreviewComponentSchema>

export const AssemblyPreviewCostLineSchema = z.object({
  costTypeId: id,
  costTypeName: z.string().nullable(),
  description: z.string().nullable(),
  amountMinor: z.string(),
})
export type AssemblyPreviewCostLine = z.infer<typeof AssemblyPreviewCostLineSchema>

export const AssemblyPreviewResponseSchema = z.object({
  outputItemId: id,
  outputQty: z.string(),
  outputBaseQty: z.string(),
  warehouseId: id,
  bomId: id.nullable(),
  components: z.array(AssemblyPreviewComponentSchema),
  costLines: z.array(AssemblyPreviewCostLineSchema),
  /** Estimated from last actual costs or item cost prices, never the posted cost. */
  estimatedMaterialCostMinor: z.string(),
  estimatedAdditionalCostMinor: z.string(),
  estimatedTotalCostMinor: z.string(),
  /** Components whose cost could not be estimated (no cost layer and no cost price). */
  uncostedItemIds: z.array(id),
  warnings: z.array(z.string()),
  isEstimate: z.literal(true),
})
export type AssemblyPreviewResponse = z.infer<typeof AssemblyPreviewResponseSchema>
