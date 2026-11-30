import { type NumberFormat } from "./number.js";
import { type StepResult, type TransformContext, type Value } from "./types.js";
export * from "./types.js";
export { DATE_FORMATS, detectDateFormat, excelSerialToIso, parseDateWithFormat } from "./date.js";
export { parseDecimalText, toMinorUnitsText, type NumberFormat } from "./number.js";
export { normalizeArabicDigits } from "./text.js";
export declare const TRANSFORM_NAMES: readonly [...string[], "substring", "replace", "prefix", "suffix", "toInt", "toDecimal", "toMinorUnits", "toBps", "abs", "negate", "scale", "roundTo", "toDate", "toDateTime", "addDays", "dateParts", "toBool", "valueMap", "statusMap", "splitTake", "splitToList", "pathSplit", "assertCurrency"];
export type TransformName = (typeof TRANSFORM_NAMES)[number];
export declare const isTransformName: (s: string) => s is TransformName;
export interface StepRuntime {
    numberFormat: NumberFormat;
    ctx: TransformContext;
}
/** Runs one catalog step. Unknown names are an args error: there is no user code path. */
export declare function runStep(fn: string, input: Value, args: Record<string, unknown> | undefined, rt: StepRuntime): StepResult;
//# sourceMappingURL=index.d.ts.map