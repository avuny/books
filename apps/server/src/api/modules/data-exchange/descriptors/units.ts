import { CreateUnitSchema } from "@avuny/contracts"
import type { EntityDescriptor } from "./types.js"

const s = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "")

export const unitsDescriptor: EntityDescriptor = {
  key: "units",
  label: { en: "Units", ar: "الوحدات" },
  permissions: { create: "create:unit", update: "update:unit" },
  targets: [
    { key: "name", label: { en: "Name", ar: "الاسم" }, required: true, importable: true, type: "text" },
    { key: "symbol", label: { en: "Symbol", ar: "الرمز" }, required: true, importable: true, type: "text" },
    { key: "type", label: { en: "Type", ar: "النوع" }, required: true, importable: true, type: "enum" },
    { key: "isActive", label: { en: "Active", ar: "نشط" }, required: false, importable: true, type: "boolean" },
  ],
  naturalKey: ["symbol", "name"],
  keyOf: (row) => `${s(row.symbol)}|${s(row.name)}`,
  validate(row) {
    const parsed = CreateUnitSchema.safeParse(row)
    if (parsed.success) return { ok: true, value: parsed.data }
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ field: String(i.path[0] ?? ""), message: i.message })),
    }
  },
}
