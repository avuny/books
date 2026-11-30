export type JsonValue = string | number | boolean | null | JsonValue[] | {
    [k: string]: JsonValue;
};
/** Value flowing between steps. Lists come from splitToList and pathSplit. */
export type Value = string | number | boolean | null | string[];
export type StepResult = {
    ok: true;
    value: Value;
} | {
    ok: false;
    code: TransformIssueCode;
};
export declare const TRANSFORM_ISSUE_CODES: readonly ["IMPORT_NUMBER_INVALID", "IMPORT_DATE_INVALID", "IMPORT_DATE_AMBIGUOUS", "IMPORT_BOOL_INVALID", "IMPORT_VALUE_UNMAPPED", "IMPORT_STEP_TYPE", "IMPORT_STEP_ARGS"];
export type TransformIssueCode = (typeof TRANSFORM_ISSUE_CODES)[number];
export interface TransformContext {
    /** Minor unit exponent of the organization currency (2 for EGP and USD). */
    currencyExponent: number;
    valueMaps: Record<string, ValueMap>;
}
export interface ValueMap {
    entries: Record<string, JsonValue>;
    /** What to do with a value that is not in the map. */
    onMissing: "error" | "keep" | "fallback";
    fallback?: JsonValue;
    caseSensitive?: boolean;
}
export declare const okStep: (value: Value) => StepResult;
export declare const failStep: (code: TransformIssueCode) => StepResult;
//# sourceMappingURL=types.d.ts.map