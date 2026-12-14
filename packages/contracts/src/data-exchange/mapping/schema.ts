import { z } from "@avuny/zod"
import { IMPORT_SOURCE_SYSTEMS } from "../constants.js"
import { TRANSFORM_NAMES } from "../transforms/index.js"

type Json = string | number | boolean | null | Json[] | { [k: string]: Json }
const JsonValueSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(JsonValueSchema), z.record(z.string(), JsonValueSchema)])
)

export type Condition =
  | { op: "eq" | "neq" | "prefix" | "suffix" | "contains"; column: string; value: string }
  | { op: "in"; column: string; values: string[] }
  | { op: "empty" | "notEmpty"; column: string }
  | { op: "and" | "or"; conditions: Condition[] }
  | { op: "not"; condition: Condition }

const col = z.string().trim().min(1).max(200)
export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ op: z.enum(["eq", "neq", "prefix", "suffix", "contains"]), column: col, value: z.string().max(200) }),
    z.object({ op: z.literal("in"), column: col, values: z.array(z.string().max(200)).min(1).max(100) }),
    z.object({ op: z.enum(["empty", "notEmpty"]), column: col }),
    z.object({ op: z.enum(["and", "or"]), conditions: z.array(ConditionSchema).min(1).max(10) }),
    z.object({ op: z.literal("not"), condition: ConditionSchema }),
  ])
)

export type SourceExpr =
  | { column: string }
  | { columns: string[] }
  | { constant: Json }
  | { when: Condition; then: SourceExpr; else?: SourceExpr }

export const SourceExprSchema: z.ZodType<SourceExpr> = z.lazy(() =>
  z.union([
    z.object({ column: col }),
    z.object({ columns: z.array(col).min(1).max(20) }),
    z.object({ constant: JsonValueSchema }),
    z.object({ when: ConditionSchema, then: SourceExprSchema, else: SourceExprSchema.optional() }),
  ])
)

/** The closed catalog. Nothing outside it can run. */
export const STEP_FUNCTIONS = [...TRANSFORM_NAMES, "concat", "resolveRef", "convertUnit"] as const

export const TransformStepSchema = z.object({
  fn: z.string().refine((f) => (STEP_FUNCTIONS as readonly string[]).includes(f), { message: "unknown transform" }),
  args: z.record(z.string(), JsonValueSchema).optional(),
})
export type TransformStepInput = z.infer<typeof TransformStepSchema>

export const MappingRuleSchema = z.object({
  target: z.string().trim().min(1).max(100),
  from: SourceExprSchema,
  steps: z.array(TransformStepSchema).max(12).default([]),
  onEmpty: z.enum(["ignore", "null", "default", "error"]).default("ignore"),
  confidence: z.number().min(0).max(100).optional(),
  /** Matches under 90 need a click before the mapping can be saved (field-mapping.md section 3). */
  confirmed: z.boolean().optional(),
})
export type MappingRule = z.infer<typeof MappingRuleSchema>

export const ValueMapSchema = z.object({
  entries: z.record(z.string(), JsonValueSchema),
  onMissing: z.enum(["error", "keep", "fallback"]).default("error"),
  fallback: JsonValueSchema.optional(),
  caseSensitive: z.boolean().optional(),
})

export const MappingDefinitionSchema = z.object({
  version: z.number().int().min(0),
  entity: z.string().trim().min(1).max(60),
  source: z.object({
    system: z.enum(IMPORT_SOURCE_SYSTEMS).default("generic"),
    profile: z.string().max(60).optional(),
    profileVersion: z.string().max(30).optional(),
  }),
  format: z.object({
    /** Date formats per target field. The user confirms ambiguous ones (R13). */
    dateFormats: z.record(z.string(), z.string().max(30)).default({}),
    decimalSeparator: z.enum([".", ","]).default("."),
    thousands: z.enum([",", ".", " ", ""]).default(","),
    trim: z.boolean().default(true),
    /**
     * Unit of the money columns in the file. "major": 5 means 5.00 and the import converts. "minor": the file
     * already holds minor units (legacy). Absent: a mapping saved before this setting existed, read as legacy
     * "minor" with a row warning. The unit is never guessed from the numbers.
     */
    moneyUnit: z.enum(["major", "minor"]).optional(),
  }),
  rules: z.array(MappingRuleSchema).max(200),
  valueMaps: z.record(z.string(), ValueMapSchema).default({}),
  defaults: z.record(z.string(), JsonValueSchema).default({}),
})
export type MappingDefinition = z.infer<typeof MappingDefinitionSchema>

/** What a descriptor tells the mapping layer about one destination field. */
export interface TargetField {
  key: string
  label: { en: string; ar: string }
  aliases?: { en?: string[]; ar?: string[] }
  required: boolean
  /** Fields the importer may not write are refused at mapping validation. */
  importable: boolean
  /** False for import-only fields such as the external id. Default true. */
  exportable?: boolean
  type: "text" | "integer" | "decimal" | "date" | "boolean" | "enum" | "ref"
  /**
   * Money fields: the person types major currency units and the import converts at the boundary
   * (amount: integer minor units, rate: minor units per unit as a decimal). See transforms/money.ts.
   */
  money?: "amount" | "rate"
}
