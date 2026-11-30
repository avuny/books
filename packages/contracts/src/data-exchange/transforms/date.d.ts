import { type StepResult, type Value } from "./types.js";
export declare const DATE_FORMATS: readonly ["YYYY-MM-DD", "YYYY/MM/DD", "DD/MM/YYYY", "MM/DD/YYYY", "DD-MM-YYYY", "MM-DD-YYYY", "DD.MM.YYYY", "D/M/YY", "M/D/YY"];
/** Days since 1899-12-30 (Excel 1900 system, with the leap-year quirk handled for dates after 1900-03-01). */
export declare function excelSerialToIso(serial: number): string | null;
/** Parses `text` with one explicit format. Returns ISO YYYY-MM-DD or null. Two-digit years: below `pivot` is 20xx, else 19xx. */
export declare function parseDateWithFormat(text: string, format: string, pivot?: number): string | null;
/**
 * For R13: which formats read every sample, and whether more than one does with different results
 * (so the user must confirm). Only formats in `candidates` are tried.
 */
export declare function detectDateFormat(samples: string[], candidates?: readonly string[]): {
    matching: string[];
    ambiguous: boolean;
};
export declare const DATE_STEP_NAMES: readonly ["toDate", "toDateTime", "addDays", "dateParts"];
/**
 * Date steps. `toDate` needs explicit `formats` (no guessing at row time) and accepts Excel serials when
 * `excelSerial` is true. Output is ISO text. There is no "now".
 */
export declare function runDateStep(fn: string, input: Value, args: Record<string, unknown>): StepResult;
//# sourceMappingURL=date.d.ts.map