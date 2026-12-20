import { CreateUnitConversionSchema, UpdateUnitConversionSchema } from "@avuny/contracts"
import type { EntityDescriptor } from "./types.js"

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/**
 * The module's create schema takes unit ids; the mapping carries the units as the cells the person
 * typed (symbol or name) and the reference step resolves them in place. Both the validator and the
 * writer go through this rename, because the importer validates the mapped row before it writes it.
 */
const toCreateInput = (row: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...row }
  if (row.fromUnit !== undefined) out.fromUnitId = row.fromUnit
  if (row.toUnit !== undefined) out.toUnitId = row.toUnit
  delete out.fromUnit
  delete out.toUnit
  return out
}

/**
 * Unit conversions (#571, U5): one row reads "1 from-unit = factor to-units", the same shape the
 * module's create schema takes. The two units are carried by symbol or name and resolved through
 * the unit descriptor, exactly as an item import resolves its base unit.
 *
 * The pair is the natural key. The same-type rule, the no-reverse-duplicate rule and the factor
 * bounds live in the unit-conversion service, so an import cannot create a rule the module itself
 * would refuse.
 */
export const unitConversionsDescriptor: EntityDescriptor = {
  key: "unit_conversion",
  label: { en: "Unit conversions", ar: "تحويلات الوحدات" },
  permissions: { create: "create:unit_conversion", update: "update:unit_conversion" },
  targets: [
    { key: "fromUnit", label: { en: "From unit", ar: "من الوحدة" }, required: true, importable: true, type: "ref" },
    { key: "toUnit", label: { en: "To unit", ar: "إلى الوحدة" }, required: true, importable: true, type: "ref" },
    { key: "factor", label: { en: "Factor", ar: "المعامل" }, required: true, importable: true, type: "decimal" },
    { key: "isActive", label: { en: "Active", ar: "نشط" }, required: false, importable: true, type: "boolean" },
  ],
  naturalKey: ["fromUnit", "toUnit"],
  keyOf: (row) => `${s(row.fromUnit).toLowerCase()}|${s(row.toUnit).toLowerCase()}`,
  references: [
    { field: "fromUnit", entity: "unit" },
    { field: "toUnit", entity: "unit" },
  ],
  prepare: toCreateInput,
  validate(row) {
    const parsed = CreateUnitConversionSchema.safeParse(toCreateInput(row))
    if (parsed.success) return { ok: true, value: parsed.data }
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ field: String(i.path[0] ?? ""), message: i.message })),
    }
  },
  validateUpdate(row) {
    const parsed = UpdateUnitConversionSchema.safeParse(toCreateInput(row))
    if (parsed.success) return { ok: true, value: parsed.data }
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ field: String(i.path[0] ?? ""), message: i.message })),
    }
  },
}
