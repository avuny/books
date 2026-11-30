import { type StepResult, type TransformContext, type Value } from "./types.js";
export interface NumberFormat {
    decimalSeparator: "." | ",";
    thousands: "," | "." | " " | "";
}
/**
 * Exact decimal text: "-1234.50". Handles currency symbols, parentheses and trailing minus
 * negatives, Arabic digits, and the chosen separators. Never uses floating point.
 */
export declare function parseDecimalText(raw: string, fmt: NumberFormat): string | null;
/** Decimal text to integer minor units, half up (away from zero), exact. */
export declare function toMinorUnitsText(dec: string, exponent: number): string;
export declare const NUMBER_STEP_NAMES: readonly ["toInt", "toDecimal", "toMinorUnits", "toBps", "abs", "negate", "scale", "roundTo"];
/** Number steps. Results are exact decimal text (or integer minor units as text) so no precision is lost. */
export declare function runNumberStep(fn: string, input: Value, args: Record<string, unknown>, fmt: NumberFormat, ctx: TransformContext): StepResult;
//# sourceMappingURL=number.d.ts.map