import { CreateItemSchema } from "@avuny/contracts"
import { makeDescriptor, t } from "./make.js"

const low = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "")
const exact = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/** Items: no cost data here. Opening stock is a later part of phase 7 and goes through its own service. */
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
  ],
  naturalKey: ["sku", "barcode", "name"],
  references: [
    { field: "categoryId", entity: "item_category" },
    { field: "baseUnitId", entity: "unit" },
  ],
  matchKeys: (row) => [
    ...(exact(row.sku) ? [`sku:${low(row.sku)}`] : []),
    ...(exact(row.barcode) ? [`barcode:${exact(row.barcode)}`] : []),
    ...(exact(row.name) ? [`name:${low(row.name)}`] : []),
  ],
  schema: CreateItemSchema,
})
