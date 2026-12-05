import { CreateItemSchema, UpdateItemSchema } from "@avuny/contracts"
import { makeDescriptor, money, t } from "./make.js"

const low = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "")
const exact = (v: unknown) => (typeof v === "string" ? v.trim() : "")

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "")
const OPENING_FIELDS = ["openingLocationId", "openingQuantity", "openingCost", "openingPostedAt"] as const

/** True when the row asks for opening stock. Opening stock exists only when an item is created. */
export const hasOpeningStock = (row: Record<string, unknown>) => OPENING_FIELDS.some((f) => !blank(row[f]))

/**
 * Flat opening stock columns become `openingStock` of the create input (one line). The cost is never
 * defaulted: a blank cost stays blank and the row is refused (costing rule R1).
 */
export function prepareItem(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row }
  for (const f of OPENING_FIELDS) delete out[f]
  if (!hasOpeningStock(row)) return out
  const line: Record<string, unknown> = {
    locationId: row.openingLocationId,
    quantity: typeof row.openingQuantity === "string" ? row.openingQuantity.trim() : row.openingQuantity,
  }
  if (!blank(row.openingCost)) line.cost = typeof row.openingCost === "string" ? row.openingCost.trim() : row.openingCost
  out.openingStock = { ...(blank(row.openingPostedAt) ? {} : { postedAt: String(row.openingPostedAt).trim() }), lines: [line] }
  return out
}

const itemSchema = {
  safeParse(row: unknown) {
    const r = row as Record<string, unknown>
    const o = r.openingStock as { lines?: Record<string, unknown>[] } | undefined
    const issues: { path: PropertyKey[]; message: string }[] = []
    if (o) {
      const l = o.lines?.[0] ?? {}
      if (blank(l.locationId)) issues.push({ path: ["openingLocationId"], message: "Opening stock needs a location" })
      if (blank(l.quantity)) issues.push({ path: ["openingQuantity"], message: "Opening stock needs a quantity" })
      if (blank(l.cost)) issues.push({ path: ["openingCost"], message: "Opening stock needs a cost per unit (enter 0 only if the stock really cost nothing)" })
      if (r.isInventoryTracked === false || String(r.isInventoryTracked).toLowerCase() === "false") {
        issues.push({ path: ["isInventoryTracked"], message: "Opening stock needs a stock-tracked item" })
      }
    }
    if (issues.length > 0) return { success: false as const, error: { issues } }
    return CreateItemSchema.safeParse(row)
  },
}

/** Items. Opening stock (new items only) goes through itemService.create, which calls costing. */
export const itemsDescriptor = makeDescriptor({
  key: "item",
  label: { en: "Items", ar: "الأصناف" },
  permissions: { create: "create:item", update: "update:item" },
  targets: [
    t("name", "Name", "الاسم", "text", true),
    t("sku", "SKU", "رمز الصنف", "text"),
    t("barcode", "Barcode", "الباركود", "text"),
    t("description", "Description", "الوصف", "text"),
    t("categoryId", "Category", "التصنيف", "ref", true),
    t("baseUnitId", "Unit", "الوحدة", "ref", true),
    t("sellingPrice", "Selling price", "سعر البيع", "decimal"),
    t("reorderPoint", "Reorder point", "حد إعادة الطلب", "decimal"),
    t("isReturnable", "Returnable", "قابل للإرجاع", "boolean"),
    t("isInventoryTracked", "Track inventory", "تتبع المخزون", "boolean"),
    t("isBatchTracked", "Track batches", "تتبع الدفعات", "boolean"),
    t("isActive", "Active", "نشط", "boolean"),
    ...[
      t("openingLocationId", "Opening stock location", "موقع الرصيد الافتتاحي", "ref"),
      t("openingQuantity", "Opening stock quantity", "كمية الرصيد الافتتاحي", "decimal"),
      money(t("openingCost", "Opening stock unit cost", "تكلفة الوحدة للرصيد الافتتاحي", "decimal"), "rate"),
      t("openingPostedAt", "Opening stock date", "تاريخ الرصيد الافتتاحي", "date"),
    ].map((f) => ({ ...f, exportable: false })),
  ],
  naturalKey: ["sku", "barcode", "name"],
  references: [
    { field: "categoryId", entity: "item_category" },
    { field: "baseUnitId", entity: "unit" },
    { field: "openingLocationId", entity: "warehouse_location" },
  ],
  // The create schema carries refinements (exactly one unit field, unitMode agreement), so zod
  // has no partial() for it. Update (and unchanged) rows validate against the PATCH schema
  // instead: every field optional, a blank required cell keeps the existing value.
  updateSchema: UpdateItemSchema,
  prepare: prepareItem,
  matchKeys: (row) => [
    ...(exact(row.sku) ? [`sku:${low(row.sku)}`] : []),
    ...(exact(row.barcode) ? [`barcode:${exact(row.barcode)}`] : []),
    ...(exact(row.name) ? [`name:${low(row.name)}`] : []),
  ],
  schema: itemSchema,
})
