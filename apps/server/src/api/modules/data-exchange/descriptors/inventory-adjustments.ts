import { InventoryAdjustmentLineInputSchema } from "@avuny/contracts"
import { makeDescriptor, t } from "./make.js"

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "")

/**
 * One row is one count line; rows with the same document key make one DRAFT adjustment. Import
 * never confirms. The cost is the user's: a blank cost stays blank (the confirm step asks for it on
 * lines that add stock), and loss lines never get a cost from the file (the engine costs them).
 * `unitCost` is in minor units per base unit, unlike item opening stock.
 */
const rowSchema = {
  safeParse(row: unknown) {
    const r = row as Record<string, unknown>
    const issues: { path: PropertyKey[]; message: string }[] = []
    if (blank(r.documentKey)) issues.push({ path: ["documentKey"], message: "Document key is required" })
    if (blank(r.date) || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.date).trim())) issues.push({ path: ["date"], message: "Use YYYY-MM-DD" })
    if (blank(r.warehouseId)) issues.push({ path: ["warehouseId"], message: "Warehouse is required" })
    if (blank(r.reasonId)) issues.push({ path: ["reasonId"], message: "Reason is required" })
    const parsed = InventoryAdjustmentLineInputSchema.safeParse({
      itemId: r.itemId,
      locationId: r.locationId,
      unitId: r.unitId,
      countedQuantity: typeof r.countedQuantity === "string" ? r.countedQuantity.trim() : r.countedQuantity,
      unitCost: blank(r.unitCost) ? undefined : String(r.unitCost).trim(),
      zeroCostReason: blank(r.zeroCostReason) ? undefined : r.zeroCostReason,
      notes: blank(r.notes) ? undefined : r.notes,
    })
    if (!parsed.success) for (const i of parsed.error.issues) issues.push({ path: i.path, message: i.message })
    else if (parsed.data.unitCost && /^0(\.0+)?$/.test(parsed.data.unitCost) && !parsed.data.zeroCostReason) {
      issues.push({ path: ["zeroCostReason"], message: "A zero cost needs a reason" })
    }
    if (issues.length > 0) return { success: false as const, error: { issues } }
    return { success: true as const, data: row }
  },
}

export const inventoryAdjustmentsDescriptor = makeDescriptor({
  key: "inventory_adjustment",
  label: { en: "Stock adjustments (drafts)", ar: "تسويات المخزون (مسودات)" },
  permissions: { create: "create:inventory-adjustment", update: "update:inventory-adjustment" },
  targets: [
    t("documentKey", "Adjustment number", "رقم التسوية", "text", true),
    t("date", "Date", "التاريخ", "date", true),
    t("warehouseId", "Warehouse", "المستودع", "ref", true),
    t("reasonId", "Reason", "السبب", "ref", true),
    t("description", "Description", "الوصف", "text"),
    t("referenceNumber", "Reference", "المرجع", "text"),
    t("itemId", "Item", "الصنف", "ref", true),
    t("locationId", "Location", "الموقع", "ref", true),
    t("unitId", "Unit", "الوحدة", "ref", true),
    t("countedQuantity", "Counted quantity", "الكمية المعدودة", "decimal", true),
    t("unitCost", "Unit cost (minor units)", "تكلفة الوحدة (بالوحدة الصغرى)", "decimal"),
    t("zeroCostReason", "Zero cost reason", "سبب التكلفة صفر", "text"),
    t("notes", "Line notes", "ملاحظات السطر", "text"),
  ].map((f) => ({ ...f, exportable: false })),
  naturalKey: ["documentKey"],
  group: true,
  references: [
    { field: "warehouseId", entity: "warehouse" },
    { field: "reasonId", entity: "inventory_adjustment_reason" },
    { field: "itemId", entity: "item" },
    { field: "locationId", entity: "warehouse_location" },
    { field: "unitId", entity: "unit" },
  ],
  schema: rowSchema,
})
