import { type StepResult, type TransformContext, type Value } from "./types.js";
export declare const MISC_STEP_NAMES: readonly ["toBool", "valueMap", "statusMap", "splitTake", "splitToList", "pathSplit", "assertCurrency"];
export declare function runMiscStep(fn: string, input: Value, args: Record<string, unknown>, ctx: TransformContext): StepResult;
//# sourceMappingURL=misc.d.ts.map