import { z } from "@avuny/zod";
import { IMPORT_SOURCE_SYSTEMS } from "../constants.js";
import { TRANSFORM_NAMES } from "../transforms/index.js";
const JsonValueSchema = z.lazy(() => z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(JsonValueSchema), z.record(z.string(), JsonValueSchema)]));
const col = z.string().trim().min(1).max(200);
export const ConditionSchema = z.lazy(() => z.union([
    z.object({ op: z.enum(["eq", "neq", "prefix", "suffix", "contains"]), column: col, value: z.string().max(200) }),
    z.object({ op: z.literal("in"), column: col, values: z.array(z.string().max(200)).min(1).max(100) }),
    z.object({ op: z.enum(["empty", "notEmpty"]), column: col }),
    z.object({ op: z.enum(["and", "or"]), conditions: z.array(ConditionSchema).min(1).max(10) }),
    z.object({ op: z.literal("not"), condition: ConditionSchema }),
]));
export const SourceExprSchema = z.lazy(() => z.union([
    z.object({ column: col }),
    z.object({ columns: z.array(col).min(1).max(20) }),
    z.object({ constant: JsonValueSchema }),
    z.object({ when: ConditionSchema, then: SourceExprSchema, else: SourceExprSchema.optional() }),
]));
/** The closed catalog. Nothing outside it can run. */
export const STEP_FUNCTIONS = [...TRANSFORM_NAMES, "concat", "resolveRef", "convertUnit"];
export const TransformStepSchema = z.object({
    fn: z.string().refine((f) => STEP_FUNCTIONS.includes(f), { message: "unknown transform" }),
    args: z.record(z.string(), JsonValueSchema).optional(),
});
export const MappingRuleSchema = z.object({
    target: z.string().trim().min(1).max(100),
    from: SourceExprSchema,
    steps: z.array(TransformStepSchema).max(12).default([]),
    onEmpty: z.enum(["ignore", "null", "default", "error"]).default("ignore"),
    confidence: z.number().min(0).max(100).optional(),
    /** Matches under 90 need a click before the mapping can be saved (field-mapping.md section 3). */
    confirmed: z.boolean().optional(),
});
export const ValueMapSchema = z.object({
    entries: z.record(z.string(), JsonValueSchema),
    onMissing: z.enum(["error", "keep", "fallback"]).default("error"),
    fallback: JsonValueSchema.optional(),
    caseSensitive: z.boolean().optional(),
});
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
    }),
    rules: z.array(MappingRuleSchema).max(200),
    valueMaps: z.record(z.string(), ValueMapSchema).default({}),
    defaults: z.record(z.string(), JsonValueSchema).default({}),
});
