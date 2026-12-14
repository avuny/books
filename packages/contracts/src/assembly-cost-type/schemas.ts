import { z } from "@avuny/zod"
import {
  ASSEMBLY_COST_KINDS,
  ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH,
  ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH,
  ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH,
} from "./constants.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()
const name = z.string().trim().min(1).max(ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH)
/** Minor units per unit of the type (for example per hour). Only prefills a line, never decides its amount. */
const rateMinor = z.string().trim().regex(/^\d{1,15}$/, "Invalid amount")

export const AssemblyCostKindSchema = z.enum(ASSEMBLY_COST_KINDS)

export const AssemblyCostTypeDtoSchema = z.object({
  id,
  name: z.string(),
  kind: AssemblyCostKindSchema,
  defaultRateMinor: z.string().nullable(),
  unitLabel: z.string().nullable(),
  isActive: z.boolean(),
  isDefault: z.boolean(),
  notes: z.string().nullable(),
  /** Ledger expense account the absorbed cost is posted to (SPEC R5). Null until the organization sets one. */
  expenseAccountId: id.nullable(),
  expenseAccountCode: z.string().nullable(),
  expenseAccountName: z.string().nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type AssemblyCostTypeDto = z.infer<typeof AssemblyCostTypeDtoSchema>

export const CreateAssemblyCostTypeSchema = z.object({
  name,
  kind: AssemblyCostKindSchema,
  defaultRateMinor: rateMinor.nullish(),
  unitLabel: z.string().trim().max(ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH).nullish(),
  notes: z.string().trim().max(ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH).nullish(),
  expenseAccountId: id.nullish(),
})
export type CreateAssemblyCostTypeInput = z.infer<typeof CreateAssemblyCostTypeSchema>

/** Activate and deactivate go through `isActive` here (SPEC section 8: through update). */
export const UpdateAssemblyCostTypeSchema = z
  .object({
    name: name.optional(),
    kind: AssemblyCostKindSchema.optional(),
    defaultRateMinor: rateMinor.nullish(),
    unitLabel: z.string().trim().max(ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH).nullish(),
    notes: z.string().trim().max(ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH).nullish(),
    /** Send null to clear the account, omit to leave it unchanged. */
    expenseAccountId: id.nullish(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field must be provided for update")
export type UpdateAssemblyCostTypeInput = z.infer<typeof UpdateAssemblyCostTypeSchema>

export const AssemblyCostTypeListQuerySchema = z.object({
  includeInactive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  kind: AssemblyCostKindSchema.optional(),
  search: z.string().trim().max(ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH).optional(),
})
export type AssemblyCostTypeListQuery = z.infer<typeof AssemblyCostTypeListQuerySchema>

export const AssemblyCostTypeListResponseSchema = z.object({ items: z.array(AssemblyCostTypeDtoSchema) })
export type AssemblyCostTypeListResponse = z.infer<typeof AssemblyCostTypeListResponseSchema>
