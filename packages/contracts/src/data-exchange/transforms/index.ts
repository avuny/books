import { DATE_STEP_NAMES, runDateStep } from "./date.js"
import { MISC_STEP_NAMES, runMiscStep } from "./misc.js"
import { NUMBER_STEP_NAMES, runNumberStep, type NumberFormat } from "./number.js"
import { TEXT_STEP_NAMES, runTextStep } from "./text.js"
import { failStep, type StepResult, type TransformContext, type Value } from "./types.js"

export * from "./types.js"
export { DATE_FORMATS, detectDateFormat, excelSerialToIso, parseDateWithFormat } from "./date.js"
export { parseDecimalText, toMinorUnitsText, type NumberFormat } from "./number.js"
export { majorToMinorText, RATE_MAX_PLACES, type MoneyKind, type MoneyResult } from "./money.js"
export { normalizeArabicDigits } from "./text.js"

export const TRANSFORM_NAMES = [...TEXT_STEP_NAMES, ...NUMBER_STEP_NAMES, ...DATE_STEP_NAMES, ...MISC_STEP_NAMES] as const
export type TransformName = (typeof TRANSFORM_NAMES)[number]

export const isTransformName = (s: string): s is TransformName => (TRANSFORM_NAMES as readonly string[]).includes(s)

export interface StepRuntime {
  numberFormat: NumberFormat
  ctx: TransformContext
}

/** Runs one catalog step. Unknown names are an args error: there is no user code path. */
export function runStep(fn: string, input: Value, args: Record<string, unknown> | undefined, rt: StepRuntime): StepResult {
  const a = args ?? {}
  if ((TEXT_STEP_NAMES as readonly string[]).includes(fn)) return runTextStep(fn, input, a)
  if ((NUMBER_STEP_NAMES as readonly string[]).includes(fn)) return runNumberStep(fn, input, a, rt.numberFormat, rt.ctx)
  if ((DATE_STEP_NAMES as readonly string[]).includes(fn)) return runDateStep(fn, input, a)
  if ((MISC_STEP_NAMES as readonly string[]).includes(fn)) return runMiscStep(fn, input, a, rt.ctx)
  return failStep("IMPORT_STEP_ARGS")
}
