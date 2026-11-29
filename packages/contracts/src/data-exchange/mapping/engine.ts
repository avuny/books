import { runStep, type StepRuntime, type TransformContext, type Value } from "../transforms/index.js"
import type { Condition, MappingDefinition, MappingRule, SourceExpr } from "./schema.js"

export interface RowIssue {
  field: string | null
  code: string
  severity: "error" | "warning"
  params?: Record<string, unknown>
}

export interface RefRequest {
  target: string
  entity: string
  strategies: string[]
  value: string
}

export interface MappingResult {
  output: Record<string, Value | undefined>
  issues: RowIssue[]
  refRequests: RefRequest[]
}

export interface ApplyContext {
  currencyExponent: number
}

const norm = (s: string) => s.trim()

/** Pure: same input, same output, in the browser and on the server (R21). */
export function applyMapping(
  def: MappingDefinition,
  headers: readonly string[],
  cells: readonly string[],
  ctx: ApplyContext
): MappingResult {
  const index = new Map<string, number>()
  headers.forEach((h, i) => {
    if (!index.has(norm(h))) index.set(norm(h), i)
  })
  const cell = (column: string): string | null => {
    const i = index.get(norm(column))
    if (i === undefined) return null
    const raw = cells[i] ?? ""
    return def.format.trim ? raw.trim() : raw
  }
  const tctx: TransformContext = { currencyExponent: ctx.currencyExponent, valueMaps: def.valueMaps as TransformContext["valueMaps"] }
  const rt: StepRuntime = { numberFormat: { decimalSeparator: def.format.decimalSeparator, thousands: def.format.thousands }, ctx: tctx }

  const test = (c: Condition): boolean => {
    switch (c.op) {
      case "and":
        return c.conditions.every(test)
      case "or":
        return c.conditions.some(test)
      case "not":
        return !test(c.condition)
      case "empty":
        return (cell(c.column) ?? "") === ""
      case "notEmpty":
        return (cell(c.column) ?? "") !== ""
      case "in":
        return c.values.includes(cell(c.column) ?? "")
      default: {
        const v = cell(c.column) ?? ""
        return c.op === "eq" ? v === c.value : c.op === "neq" ? v !== c.value : c.op === "prefix" ? v.startsWith(c.value) : c.op === "suffix" ? v.endsWith(c.value) : v.includes(c.value)
      }
    }
  }

  /** Resolves a source expression to a value. A missing column is reported once per rule by the caller. */
  const read = (e: SourceExpr): { value: Value; missing: string[] } => {
    if ("column" in e) {
      const v = cell(e.column)
      return { value: v, missing: v === null ? [e.column] : [] }
    }
    if ("columns" in e) {
      const vals = e.columns.map(cell)
      return { value: vals.map((v) => v ?? ""), missing: e.columns.filter((_, i) => vals[i] === null) }
    }
    if ("constant" in e) {
      const c = e.constant
      return { value: typeof c === "string" || typeof c === "number" || typeof c === "boolean" || c === null ? c : JSON.stringify(c), missing: [] }
    }
    return test(e.when) ? read(e.then) : e.else ? read(e.else) : { value: null, missing: [] }
  }

  const output: MappingResult["output"] = {}
  const issues: RowIssue[] = []
  const refRequests: RefRequest[] = []
  const emptyValue = (v: Value) => v === null || v === "" || (Array.isArray(v) && v.every((x) => x === ""))

  for (const rule of def.rules) {
    const { value: first, missing } = read(rule.from)
    for (const m of missing) issues.push({ field: rule.target, code: "IMPORT_COLUMN_MISSING", severity: "warning", params: { column: m } })
    let value: Value = first
    let failed = false
    for (const step of rule.steps) {
      if (step.fn === "concat") {
        const sep = typeof step.args?.separator === "string" ? step.args.separator : " "
        value = Array.isArray(value) ? value.filter((v) => v !== "").join(sep) : value
        continue
      }
      if (step.fn === "resolveRef") {
        if (Array.isArray(value) || value === null || value === "") continue
        refRequests.push({
          target: rule.target,
          entity: String(step.args?.entity ?? ""),
          strategies: Array.isArray(step.args?.strategies) ? (step.args!.strategies as string[]) : [],
          value: String(value),
        })
        continue
      }
      const r = runStep(step.fn, value, step.args as Record<string, unknown> | undefined, rt)
      if (!r.ok) {
        issues.push({ field: rule.target, code: r.code, severity: "error", params: { fn: step.fn } })
        failed = true
        break
      }
      value = r.value
    }
    if (failed) continue
    const final = emptyValue(value) ? applyEmpty(rule, def, issues, output) : value
    if (final !== undefined) output[rule.target] = final
  }
  return { output, issues, refRequests }
}

function applyEmpty(rule: MappingRule, def: MappingDefinition, issues: RowIssue[], _out: MappingResult["output"]): Value | undefined {
  switch (rule.onEmpty) {
    case "ignore":
      return undefined
    case "null":
      return null
    case "default": {
      const d = def.defaults[rule.target]
      return typeof d === "string" || typeof d === "number" || typeof d === "boolean" || d === null ? d : d === undefined ? undefined : JSON.stringify(d)
    }
    case "error":
      issues.push({ field: rule.target, code: "IMPORT_REQUIRED_EMPTY", severity: "error" })
      return undefined
  }
}
