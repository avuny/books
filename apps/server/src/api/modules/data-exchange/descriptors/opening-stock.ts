import { makeDescriptor, money, t } from "./make.js"

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "")
const DATE = /^\d{4}-\d{2}-\d{2}$/
const DECIMAL = /^\d{1,12}(\.\d{1,6})?$/

/**
 * One row is one batch of one existing item at one location, as of a date. Posts on the stock-movement
 * engine as an opening balance (Dr Inventory / Cr Opening Balance Equity). Nothing is defaulted: a blank
 * cost, batch number or date is refused, and 0 is accepted as an explicit cost.
 */
const rowSchema = {
  safeParse(row: unknown) {
    const r = row as Record<string, unknown>
    const issues: { path: PropertyKey[]; message: string }[] = []
    const need = (field: string, message: string) => blank(r[field]) && issues.push({ path: [field], message })
    need("itemId", "Item is required")
    need("locationId", "Location is required")
    need("batchNumber", "Batch number is required")
    need("quantity", "Quantity is required")
    need("unitCost", "Unit cost is required (0 is allowed)")
    need("asOf", "As-of date is required")
    if (!blank(r.quantity) && (!DECIMAL.test(String(r.quantity).trim()) || Number(r.quantity) <= 0)) issues.push({ path: ["quantity"], message: "Quantity must be a number above 0" })
    if (!blank(r.unitCost) && !DECIMAL.test(String(r.unitCost).trim())) issues.push({ path: ["unitCost"], message: "Unit cost must be a number, 0 or more" })
    for (const f of ["asOf", "expiresOn", "manufacturedOn"]) {
      if (!blank(r[f]) && !DATE.test(String(r[f]).trim())) issues.push({ path: [f], message: "Use YYYY-MM-DD" })
    }
    if (!blank(r.expiresOn) && !blank(r.manufacturedOn) && String(r.expiresOn).trim() < String(r.manufacturedOn).trim()) {
      issues.push({ path: ["expiresOn"], message: "The expiry date cannot be before the manufacturing date" })
    }
    if (issues.length > 0) return { success: false as const, error: { issues } }
    return { success: true as const, data: row }
  },
}

export const openingStockDescriptor = makeDescriptor({
  key: "item_opening_stock",
  label: { en: "Opening stock for existing items", ar: "رصيد افتتاحي لأصناف موجودة" },
  permissions: { create: "update:item", update: "update:item" },
  targets: [
    t("itemId", "Item", "الصنف", "ref", true),
    t("locationId", "Location", "الموقع", "ref", true),
    t("batchNumber", "Batch number", "رقم الدفعة", "text", true),
    t("quantity", "Quantity", "الكمية", "decimal", true),
    t("unitId", "Unit (blank = base unit)", "الوحدة (فارغ = الأساسية)", "ref"),
    money(t("unitCost", "Unit cost (per unit above)", "تكلفة الوحدة", "decimal", true), "rate"),
    t("manufacturedOn", "Manufactured on", "تاريخ التصنيع", "date"),
    t("expiresOn", "Expires on", "تاريخ الانتهاء", "date"),
    t("asOf", "As-of date", "بتاريخ", "date", true),
  ].map((f) => ({ ...f, exportable: false })),
  naturalKey: ["itemId", "locationId", "batchNumber"],
  references: [
    { field: "itemId", entity: "item" },
    { field: "locationId", entity: "warehouse_location" },
    { field: "unitId", entity: "unit" },
  ],
  schema: rowSchema,
})
