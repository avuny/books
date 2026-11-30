import { z } from "@avuny/zod";
type Json = string | number | boolean | null | Json[] | {
    [k: string]: Json;
};
export type Condition = {
    op: "eq" | "neq" | "prefix" | "suffix" | "contains";
    column: string;
    value: string;
} | {
    op: "in";
    column: string;
    values: string[];
} | {
    op: "empty" | "notEmpty";
    column: string;
} | {
    op: "and" | "or";
    conditions: Condition[];
} | {
    op: "not";
    condition: Condition;
};
export declare const ConditionSchema: z.ZodType<Condition>;
export type SourceExpr = {
    column: string;
} | {
    columns: string[];
} | {
    constant: Json;
} | {
    when: Condition;
    then: SourceExpr;
    else?: SourceExpr;
};
export declare const SourceExprSchema: z.ZodType<SourceExpr>;
/** The closed catalog. Nothing outside it can run. */
export declare const STEP_FUNCTIONS: readonly [...string[], "substring", "replace", "prefix", "suffix", "toInt", "toDecimal", "toMinorUnits", "toBps", "abs", "negate", "scale", "roundTo", "toDate", "toDateTime", "addDays", "dateParts", "toBool", "valueMap", "statusMap", "splitTake", "splitToList", "pathSplit", "assertCurrency", "concat", "resolveRef", "convertUnit"];
export declare const TransformStepSchema: z.ZodObject<{
    fn: z.ZodString;
    args: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>>;
}, z.core.$strip>;
export type TransformStepInput = z.infer<typeof TransformStepSchema>;
export declare const MappingRuleSchema: z.ZodObject<{
    target: z.ZodString;
    from: z.ZodType<SourceExpr, unknown, z.core.$ZodTypeInternals<SourceExpr, unknown>>;
    steps: z.ZodDefault<z.ZodArray<z.ZodObject<{
        fn: z.ZodString;
        args: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>>;
    }, z.core.$strip>>>;
    onEmpty: z.ZodDefault<z.ZodEnum<{
        default: "default";
        null: "null";
        error: "error";
        ignore: "ignore";
    }>>;
    confidence: z.ZodOptional<z.ZodNumber>;
    confirmed: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type MappingRule = z.infer<typeof MappingRuleSchema>;
export declare const ValueMapSchema: z.ZodObject<{
    entries: z.ZodRecord<z.ZodString, z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>;
    onMissing: z.ZodDefault<z.ZodEnum<{
        error: "error";
        keep: "keep";
        fallback: "fallback";
    }>>;
    fallback: z.ZodOptional<z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>;
    caseSensitive: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export declare const MappingDefinitionSchema: z.ZodObject<{
    version: z.ZodNumber;
    entity: z.ZodString;
    source: z.ZodObject<{
        system: z.ZodDefault<z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>>;
        profile: z.ZodOptional<z.ZodString>;
        profileVersion: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    format: z.ZodObject<{
        dateFormats: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodString>>;
        decimalSeparator: z.ZodDefault<z.ZodEnum<{
            ",": ",";
            ".": ".";
        }>>;
        thousands: z.ZodDefault<z.ZodEnum<{
            "": "";
            ",": ",";
            ".": ".";
            " ": " ";
        }>>;
        trim: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>;
    rules: z.ZodArray<z.ZodObject<{
        target: z.ZodString;
        from: z.ZodType<SourceExpr, unknown, z.core.$ZodTypeInternals<SourceExpr, unknown>>;
        steps: z.ZodDefault<z.ZodArray<z.ZodObject<{
            fn: z.ZodString;
            args: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>>;
        }, z.core.$strip>>>;
        onEmpty: z.ZodDefault<z.ZodEnum<{
            default: "default";
            null: "null";
            error: "error";
            ignore: "ignore";
        }>>;
        confidence: z.ZodOptional<z.ZodNumber>;
        confirmed: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>;
    valueMaps: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodObject<{
        entries: z.ZodRecord<z.ZodString, z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>;
        onMissing: z.ZodDefault<z.ZodEnum<{
            error: "error";
            keep: "keep";
            fallback: "fallback";
        }>>;
        fallback: z.ZodOptional<z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>;
        caseSensitive: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>>;
    defaults: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodType<Json, unknown, z.core.$ZodTypeInternals<Json, unknown>>>>;
}, z.core.$strip>;
export type MappingDefinition = z.infer<typeof MappingDefinitionSchema>;
/** What a descriptor tells the mapping layer about one destination field. */
export interface TargetField {
    key: string;
    label: {
        en: string;
        ar: string;
    };
    aliases?: {
        en?: string[];
        ar?: string[];
    };
    required: boolean;
    /** Fields the importer may not write are refused at mapping validation. */
    importable: boolean;
    /** False for import-only fields such as the external id. Default true. */
    exportable?: boolean;
    type: "text" | "integer" | "decimal" | "date" | "boolean" | "enum" | "ref";
}
export {};
//# sourceMappingURL=schema.d.ts.map