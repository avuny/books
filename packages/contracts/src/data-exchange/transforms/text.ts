import { failStep, okStep, type StepResult, type Value } from "./types.js"

const str = (v: Value): string | null => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : null)

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩"
const EXT_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹"

export function normalizeArabicDigits(s: string): string {
  let out = ""
  for (const ch of s) {
    const a = ARABIC_INDIC.indexOf(ch)
    const e = EXT_ARABIC_INDIC.indexOf(ch)
    out += a >= 0 ? String(a) : e >= 0 ? String(e) : ch
  }
  return out.replace(/٫/g, ".").replace(/٬/g, ",")
}

type TextFn = (s: string, args: Record<string, unknown>) => string

const TEXT_FNS: Record<string, TextFn> = {
  trim: (s) => s.trim(),
  collapseSpaces: (s) => s.trim().replace(/\s+/g, " "),
  upper: (s) => s.toUpperCase(),
  lower: (s) => s.toLowerCase(),
  title: (s) => s.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_, p: string, c: string) => p + c.toUpperCase()),
  /** Latin diacritics only. Arabic marks are never touched. */
  stripDiacritics: (s) =>
    s
      .normalize("NFD")
      .replace(/([A-Za-z])[\u0300-\u036f]+/g, "$1")
      .normalize("NFC"),
  normalizeArabicDigits,
  normalizeIdentifier: (s, a) => {
    const t = s.replace(/[\s\-_.]/g, "")
    return a.case === "upper" ? t.toUpperCase() : a.case === "lower" ? t.toLowerCase() : t
  },
}

export const TEXT_STEP_NAMES = [...Object.keys(TEXT_FNS), "substring", "replace", "prefix", "suffix"] as const

/** Text steps. Null passes through; numbers and booleans are read as text. Lists are a type error. */
export function runTextStep(fn: string, input: Value, args: Record<string, unknown> = {}): StepResult {
  if (input === null) return okStep(null)
  const s = str(input)
  if (s === null) return failStep("IMPORT_STEP_TYPE")
  const simple = TEXT_FNS[fn]
  if (simple) return okStep(simple(s, args))
  switch (fn) {
    case "substring": {
      const start = Number(args.start ?? 0)
      const length = args.length === undefined ? undefined : Number(args.length)
      if (!Number.isInteger(start) || start < 0 || (length !== undefined && (!Number.isInteger(length) || length < 0)))
        return failStep("IMPORT_STEP_ARGS")
      return okStep(length === undefined ? s.slice(start) : s.slice(start, start + length))
    }
    case "replace": {
      // Literal only: no patterns from templates.
      if (typeof args.find !== "string" || args.find === "" || typeof args.with !== "string") return failStep("IMPORT_STEP_ARGS")
      return okStep(s.split(args.find).join(args.with))
    }
    case "prefix":
      return typeof args.value === "string" ? okStep(args.value + s) : failStep("IMPORT_STEP_ARGS")
    case "suffix":
      return typeof args.value === "string" ? okStep(s + args.value) : failStep("IMPORT_STEP_ARGS")
  }
  return failStep("IMPORT_STEP_ARGS")
}
