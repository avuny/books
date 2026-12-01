import { AUTO_CONFIRM_CONFIDENCE } from "./suggest.js"
import type { MappingDefinition, TargetField } from "./schema.js"

export const MAPPING_ISSUE_CODES = [
  "IMPORT_MAP_TARGET_UNKNOWN",
  "IMPORT_MAP_TARGET_PROTECTED",
  "IMPORT_MAP_DUPLICATE_TARGET",
  "IMPORT_MAP_REQUIRED_MISSING",
  "IMPORT_MAP_UNCONFIRMED",
  "IMPORT_MAP_REF_ON_NON_REF",
  "IMPORT_MAP_UPDATE_FIELD",
  "IMPORT_MAP_VALUE_MAP_MISSING",
  "IMPORT_MAP_COLUMN_UNKNOWN",
  "IMPORT_MAP_MONEY_UNIT_REQUIRED",
] as const
export type MappingIssueCode = (typeof MAPPING_ISSUE_CODES)[number]

export interface MappingIssue {
  code: MappingIssueCode
  target?: string
  column?: string
}

export interface ValidateOptions {
  /** Header texts of the uploaded file. When set, rules that read a missing column are reported. */
  headers?: readonly string[]
  /** For UPDATE_ONLY and UPSERT: fields the user chose to update. Each must be in the descriptor `updatable` list. */
  updatableFields?: readonly string[]
  descriptorUpdatable?: readonly string[]
}

function columnsOf(e: MappingDefinition["rules"][number]["from"]): string[] {
  if ("column" in e) return [e.column]
  if ("columns" in e) return e.columns
  if ("when" in e) return [...columnsOf(e.then), ...(e.else ? columnsOf(e.else) : [])]
  return []
}

/**
 * Semantic checks for a mapping (field-mapping.md sections 6 and 7): targets exist and are importable,
 * no duplicate targets, required fields covered, low confidence matches confirmed, reference steps only on
 * reference fields, value maps exist, update set inside `updatable`. Pure.
 */
export function validateMapping(def: MappingDefinition, targets: readonly TargetField[], opts: ValidateOptions = {}): MappingIssue[] {
  const byKey = new Map(targets.map((t) => [t.key, t]))
  const issues: MappingIssue[] = []
  const seen = new Set<string>()
  for (const rule of def.rules) {
    const t = byKey.get(rule.target)
    if (!t) issues.push({ code: "IMPORT_MAP_TARGET_UNKNOWN", target: rule.target })
    else if (!t.importable) issues.push({ code: "IMPORT_MAP_TARGET_PROTECTED", target: rule.target })
    if (seen.has(rule.target)) issues.push({ code: "IMPORT_MAP_DUPLICATE_TARGET", target: rule.target })
    seen.add(rule.target)
    if ((rule.confidence ?? 100) < AUTO_CONFIRM_CONFIDENCE && !rule.confirmed) issues.push({ code: "IMPORT_MAP_UNCONFIRMED", target: rule.target })
    for (const step of rule.steps) {
      if (step.fn === "resolveRef" && t && t.type !== "ref") issues.push({ code: "IMPORT_MAP_REF_ON_NON_REF", target: rule.target })
      if ((step.fn === "valueMap" || step.fn === "statusMap") && !(typeof step.args?.map === "string" && step.args.map in def.valueMaps))
        issues.push({ code: "IMPORT_MAP_VALUE_MAP_MISSING", target: rule.target })
    }
    if (t?.money && !def.format.moneyUnit && !rule.steps.some((st) => st.fn === "toMinorUnits")) {
      issues.push({ code: "IMPORT_MAP_MONEY_UNIT_REQUIRED", target: rule.target })
    }
    if (opts.headers) {
      const known = new Set(opts.headers.map((h) => h.trim()))
      for (const c of columnsOf(rule.from)) if (!known.has(c.trim())) issues.push({ code: "IMPORT_MAP_COLUMN_UNKNOWN", target: rule.target, column: c })
    }
  }
  for (const t of targets) {
    if (t.required && t.importable && !seen.has(t.key) && !(t.key in def.defaults)) issues.push({ code: "IMPORT_MAP_REQUIRED_MISSING", target: t.key })
  }
  if (opts.updatableFields && opts.descriptorUpdatable) {
    const allowed = new Set(opts.descriptorUpdatable)
    for (const f of opts.updatableFields) if (!allowed.has(f)) issues.push({ code: "IMPORT_MAP_UPDATE_FIELD", target: f })
  }
  return issues
}
