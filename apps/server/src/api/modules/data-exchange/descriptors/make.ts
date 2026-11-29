import type { TargetField } from "@avuny/contracts"
import type { DescriptorReference, EntityDescriptor } from "./types.js"

interface Schema {
  safeParse(v: unknown): { success: true; data: unknown } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }
}

const norm = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v == null ? "" : String(v).toLowerCase())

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
  schema: Schema
}): EntityDescriptor {
  return {
    key: def.key,
    label: def.label,
    permissions: def.permissions,
    targets: def.targets,
    naturalKey: def.naturalKey,
    references: def.references,
    keyOf: (row) => def.naturalKey.map((k) => norm(row[k])).join("|"),
    validate(row) {
      const parsed = def.schema.safeParse(row)
      if (parsed.success) return { ok: true, value: parsed.data }
      return { ok: false, issues: parsed.error.issues.map((i) => ({ field: String(i.path[0] ?? ""), message: i.message })) }
    },
  }
}
