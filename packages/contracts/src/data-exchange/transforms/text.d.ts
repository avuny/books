import { type StepResult, type Value } from "./types.js";
export declare function normalizeArabicDigits(s: string): string;
export declare const TEXT_STEP_NAMES: readonly [...string[], "substring", "replace", "prefix", "suffix"];
/** Text steps. Null passes through; numbers and booleans are read as text. Lists are a type error. */
export declare function runTextStep(fn: string, input: Value, args?: Record<string, unknown>): StepResult;
//# sourceMappingURL=text.d.ts.map