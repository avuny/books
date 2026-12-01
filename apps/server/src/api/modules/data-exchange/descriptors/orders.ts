import { CreatePurchaseOrderSchema, CreateSalesOrderSchema } from "@avuny/contracts"
import { makeDescriptor, money, t } from "./make.js"

/** Stand-in for ids that are filled in when the document is written (default unit and location). */
const PLACEHOLDER_ID = "11111111-1111-4111-8111-111111111111"

type Kind = "sales" | "purchase"

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : v)
const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "")
const put = (o: Record<string, unknown>, k: string, v: unknown) => {
  if (!blank(v)) o[k] = clean(v)
}

/** Splits a flat row into the header fields and the one line it carries, as the create contract expects them. */
export function splitOrderRow(kind: Kind, row: Record<string, unknown>, fill: { unitId?: string; locationId?: string } = {}) {
  const header: Record<string, unknown> = {}
  put(header, "partyId", row.partyId)
  put(header, "orderDate", row.orderDate)
  put(header, kind === "sales" ? "requestedDeliveryDate" : "expectedDeliveryDate", row.deliveryDate)
  put(header, "paymentTermId", row.paymentTermId)
  put(header, "warehouseId", row.warehouseId)
  put(header, kind === "sales" ? "customerReference" : "supplierReference", row.reference)
  put(header, "notes", row.notes)
  const line: Record<string, unknown> = {}
  put(line, "itemId", row.itemId)
  put(line, "description", row.description)
  put(line, "unitId", row.unitId ?? fill.unitId)
  put(line, "locationId", row.locationId ?? fill.locationId)
  put(line, "orderedQty", row.orderedQty)
  put(line, "unitPrice", row.unitPrice)
  put(line, "discountAmount", row.discountAmount)
  if (!blank(row.discountRateBps)) line.discountRateBps = Number(row.discountRateBps)
  if (!blank(row.taxRateBps)) line.taxRateBps = Number(row.taxRateBps)
  put(line, "notes", row.lineNotes)
  return { header, line }
}

/**
 * One row is one document line; rows with the same document key make one draft. The row is checked
 * with the module's own create contract (header plus this one line). The unit and the location may be
 * left out: they are filled from the item and the warehouse when the document is written.
 */
function rowSchema(kind: Kind) {
  const schema = kind === "sales" ? CreateSalesOrderSchema : CreatePurchaseOrderSchema
  return {
    safeParse(row: unknown) {
      const r = row as Record<string, unknown>
      const issues: { path: PropertyKey[]; message: string }[] = []
      if (blank(r.documentKey)) issues.push({ path: ["documentKey"], message: "Document number is required" })
      if (!blank(r.documentTotal) && !/^\d{1,15}$/.test(String(r.documentTotal).trim())) {
        issues.push({ path: ["documentTotal"], message: "Expected a whole number of minor units" })
      }
      if (!blank(r.orderedQty) && !(Number(r.orderedQty) > 0)) issues.push({ path: ["orderedQty"], message: "Quantity must be greater than zero" })
      const { header, line } = splitOrderRow(kind, r, { unitId: PLACEHOLDER_ID, locationId: PLACEHOLDER_ID })
      const parsed = schema.safeParse({ ...header, lines: [line] })
      if (!parsed.success) {
        for (const i of parsed.error.issues) {
          const p = i.path[0] === "lines" ? i.path.slice(2) : i.path
          issues.push({ path: p, message: i.message })
        }
      }
      if (issues.length > 0) return { success: false as const, error: { issues } }
      return { success: true as const, data: row }
    },
  }
}

const commonTargets = (kind: Kind) => [
  t("documentKey", "Document number", "رقم المستند", "text", true),
  t("partyId", kind === "sales" ? "Customer" : "Vendor", kind === "sales" ? "العميل" : "المورّد", "ref", true),
  t("orderDate", "Order date", "تاريخ الطلب", "date", true),
  t("deliveryDate", kind === "sales" ? "Requested delivery date" : "Expected delivery date", kind === "sales" ? "تاريخ التسليم المطلوب" : "تاريخ التسليم المتوقع", "date"),
  t("warehouseId", "Warehouse", "المستودع", "ref"),
  t("paymentTermId", "Payment term", "شرط الدفع", "ref"),
  t("reference", kind === "sales" ? "Customer reference" : "Supplier reference", kind === "sales" ? "مرجع العميل" : "مرجع المورّد", "text"),
  t("notes", "Notes", "ملاحظات", "text"),
  money(t("documentTotal", "Document total (check only)", "إجمالي المستند (للمطابقة فقط)", "integer"), "amount"),
  t("itemId", "Item", "الصنف", "ref", true),
  t("description", "Line description", "وصف السطر", "text"),
  t("unitId", "Unit", "الوحدة", "ref"),
  t("locationId", "Location", "الموقع", "ref"),
  t("orderedQty", "Quantity", "الكمية", "decimal", true),
  money(t("unitPrice", "Unit price", "سعر الوحدة", "integer", true), "amount"),
  money(t("discountAmount", "Discount amount", "مبلغ الخصم", "integer"), "amount"),
  t("discountRateBps", "Discount rate (bps)", "نسبة الخصم (نقطة أساس)", "integer"),
  t("taxRateBps", "Tax rate (bps)", "نسبة الضريبة (نقطة أساس)", "integer"),
  t("lineNotes", "Line notes", "ملاحظات السطر", "text"),
].map((f) => ({ ...f, exportable: false }))

const make = (kind: Kind) =>
  makeDescriptor({
    key: kind === "sales" ? "sales_order" : "purchase_order",
    label: kind === "sales" ? { en: "Sales orders (drafts)", ar: "أوامر البيع (مسودات)" } : { en: "Purchase orders (drafts)", ar: "أوامر الشراء (مسودات)" },
    permissions:
      kind === "sales"
        ? { create: "create:sales-order", update: "update:sales-order" }
        : { create: "create:purchase-order", update: "update:purchase-order" },
    targets: commonTargets(kind),
    naturalKey: ["documentKey"],
    group: true,
    references: [
      { field: "partyId", entity: kind === "sales" ? "customer" : "vendor" },
      { field: "warehouseId", entity: "warehouse" },
      { field: "paymentTermId", entity: "payment_term" },
      { field: "itemId", entity: "item" },
      { field: "unitId", entity: "unit" },
      { field: "locationId", entity: "warehouse_location" },
    ],
    schema: rowSchema(kind),
  })

export const salesOrdersDescriptor = make("sales")
export const purchaseOrdersDescriptor = make("purchase")
