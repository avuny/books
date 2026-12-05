import type { TargetField } from "@avuny/contracts"
import type { DescriptorReference, EntityDescriptor } from "./types.js"

interface Schema {
  safeParse(v: unknown): { success: true; data: unknown } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }
}

const norm = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v == null ? "" : String(v).toLowerCase())

/** Import-only column: the id of the record in the source system. Recorded in external_identifiers. */
export const EXTERNAL_ID_TARGET: TargetField = {
  key: "externalId",
  label: { en: "External ID", ar: "المعرّف الخارجي" },
  required: false,
  importable: true,
  exportable: false,
  type: "text",
}

/** Marks a field as money: the file carries major currency units, the import converts to minor units (transforms/money.ts). */
export function money(f: TargetField, kind: NonNullable<TargetField["money"]>): TargetField {
  return { ...f, money: kind }
}

export function t(key: string, en: string, ar: string, type: TargetField["type"], required = false): TargetField {
  return { key, label: { en, ar }, required, importable: true, type }
}

const TRUE_WORDS = new Set(["true", "1", "yes"])
const FALSE_WORDS = new Set(["false", "0", "no"])

/**
 * Typed-cell coercion: string cells to their TargetField type, in place. Staged rows are all
 * strings, but the create schemas expect integers and booleans, so an integer or boolean column
 * could never import (#479 finding from #727's run). Decimal cells stay text: this codebase
 * carries decimals as canonical decimal text (see the money boundary in import-validate.ts),
 * money cells keep their text for that boundary, and text, enum, date and ref cells are left
 * alone too. A value that does not parse stays a string,
 * so the schema error says what the file held. Blank cells are left blank: absent on create
 * (schema defaults apply), skipped on update (blank cells never erase).
 */
export function coerceTypedCells(
  targets: readonly TargetField[],
  row: Record<string, unknown>
): void {
  for (const target of targets) {
    // Money cells keep their text for the money boundary in import-validate.ts, which parses them
    // with the mapping's separators and unit setting.
    if (target.money) continue
    const v = row[target.key]
    if (typeof v !== "string") continue
    const s = v.trim()
    if (s === "") continue
    switch (target.type) {
      case "integer":
        if (/^[+-]?\d+$/.test(s)) row[target.key] = Number(s)
        break
      case "boolean": {
        const w = s.toLowerCase()
        if (TRUE_WORDS.has(w)) row[target.key] = true
        else if (FALSE_WORDS.has(w)) row[target.key] = false
        break
      }
      default:
        break
    }
  }
}

/** Builds a descriptor whose validation is the module create schema. */
export function makeDescriptor(def: {
  key: string
  label: { en: string; ar: string }
  permissions: { create: string; update: string }
  targets: readonly TargetField[]
  naturalKey: readonly string[]
  references?: readonly DescriptorReference[]
  matchKeys?: (row: Record<string, unknown>) => string[]
  prepare?: (row: Record<string, unknown>) => Record<string, unknown>
  group?: boolean
  schema: Schema
  /** Hand-written update validation for schemas whose create form carries refinements (zod has no
   * partial() for those), for example the party create schema. Must implement the import update
   * semantics: every field optional, refinements applied to supplied values only. */
  updateSchema?: Schema
}): EntityDescriptor {
  return {
    key: def.key,
    label: def.label,
    permissions: def.permissions,
    targets: [...def.targets, EXTERNAL_ID_TARGET],
    naturalKey: def.naturalKey,
    references: def.references,
    matchKeys: def.matchKeys,
    prepare: def.prepare,
    group: def.group,
    keyOf: def.matchKeys ? (row) => def.matchKeys!(row)[0] ?? "" : (row) => def.naturalKey.map((k) => norm(row[k])).join("|"),
    validate(row) {
      return runSchema(def, def.schema, row)
    },
    // An update row may leave required create fields blank (the cell keeps the existing value),
    // so it is checked against the all-optional shape of the create schema. Schemas without a
    // partial form fall back to the full check.
    validateUpdate(row) {
      let schema = def.updateSchema
      if (schema) return runSchema(def, schema, row)
      const withPartial = def.schema as Schema & { partial?: () => Schema }
      schema = def.schema
      if (typeof withPartial.partial === "function") {
        try {
          schema = withPartial.partial()
        } catch {
          // Zod refuses partial() on an object schema that carries refinements (for example the
          // party schemas); those rows keep the full create check.
        }
      }
      return runSchema(def, schema, row)
    },
  }
}

function runSchema(def: { prepare?: (row: Record<string, unknown>) => Record<string, unknown> }, schema: Schema, row: Record<string, unknown>) {
  const parsed = schema.safeParse(def.prepare ? def.prepare(row) : row)
  if (parsed.success) return { ok: true as const, value: parsed.data }
  return { ok: false as const, issues: parsed.error.issues.map((i) => ({ field: String(i.path[0] ?? ""), message: i.message })) }
}
