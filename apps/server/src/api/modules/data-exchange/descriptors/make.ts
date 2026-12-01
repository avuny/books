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
      const parsed = def.schema.safeParse(def.prepare ? def.prepare(row) : row)
      if (parsed.success) return { ok: true, value: parsed.data }
      return { ok: false, issues: parsed.error.issues.map((i) => ({ field: String(i.path[0] ?? ""), message: i.message })) }
    },
  }
}
