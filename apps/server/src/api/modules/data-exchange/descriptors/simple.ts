import {
  CreateAccountSchema,
  CreateItemCategorySchema,
  CreatePaymentTermSchema,
  CreateWarehouseLocationSchema,
  CreateWarehouseSchema,
} from "@avuny/contracts"
import { makeDescriptor, t } from "./make.js"

export const categoriesDescriptor = makeDescriptor({
  key: "item_category",
  label: { en: "Item categories", ar: "تصنيفات الأصناف" },
  permissions: { create: "create:item-category", update: "update:item-category" },
  targets: [
    t("name", "Name", "الاسم", "text", true),
    t("description", "Description", "الوصف", "text"),
    t("parentId", "Parent category", "التصنيف الأب", "ref"),
    t("isActive", "Active", "نشط", "boolean"),
  ],
  naturalKey: ["parentId", "name"],
  references: [{ field: "parentId", entity: "item_category" }],
  schema: CreateItemCategorySchema,
})

export const paymentTermsDescriptor = makeDescriptor({
  key: "payment_term",
  label: { en: "Payment terms", ar: "شروط الدفع" },
  permissions: { create: "create:payment-term", update: "update:payment-term" },
  targets: [
    t("name", "Name", "الاسم", "text", true),
    t("method", "Method", "الطريقة", "enum"),
    t("days", "Days", "الأيام", "integer"),
    t("isActive", "Active", "نشط", "boolean"),
  ],
  naturalKey: ["name"],
  schema: CreatePaymentTermSchema,
})

export const accountsDescriptor = makeDescriptor({
  key: "accounting",
  label: { en: "Chart of accounts", ar: "دليل الحسابات" },
  permissions: { create: "create:accounting", update: "update:accounting" },
  targets: [
    t("code", "Code", "الرمز", "text", true),
    t("name", "Name", "الاسم", "text", true),
    t("type", "Type", "النوع", "enum", true),
    t("normalBalance", "Normal balance", "الرصيد الطبيعي", "enum"),
    t("description", "Description", "الوصف", "text"),
    t("parentId", "Parent account", "الحساب الأب", "ref"),
    t("allowPosting", "Allow posting", "السماح بالترحيل", "boolean"),
  ],
  naturalKey: ["code"],
  references: [{ field: "parentId", entity: "accounting" }],
  schema: CreateAccountSchema,
})

export const warehousesDescriptor = makeDescriptor({
  key: "warehouse",
  label: { en: "Warehouses", ar: "المستودعات" },
  permissions: { create: "create:warehouse", update: "update:warehouse" },
  targets: [
    t("code", "Code", "الرمز", "text", true),
    t("name", "Name", "الاسم", "text", true),
    t("description", "Description", "الوصف", "text"),
    t("type", "Type", "النوع", "enum"),
    t("addressLine", "Address", "العنوان", "text"),
    t("city", "City", "المدينة", "text"),
    t("region", "Region", "المنطقة", "text"),
    t("postalCode", "Postal code", "الرمز البريدي", "text"),
    t("countryCode", "Country code", "رمز الدولة", "text"),
    t("createDefaultLocation", "Create default location", "إنشاء موقع افتراضي", "boolean"),
  ],
  naturalKey: ["code"],
  schema: CreateWarehouseSchema,
})

export const locationsDescriptor = makeDescriptor({
  key: "warehouse_location",
  label: { en: "Warehouse locations", ar: "مواقع المستودع" },
  permissions: { create: "create:warehouse-location", update: "update:warehouse-location" },
  targets: [
    t("code", "Code", "الرمز", "text", true),
    t("name", "Name", "الاسم", "text"),
    t("type", "Type", "النوع", "enum", true),
    t("parentId", "Parent location", "الموقع الأب", "ref"),
    t("purpose", "Purpose", "الغرض", "enum"),
    t("barcode", "Barcode", "الباركود", "text"),
    t("sortOrder", "Sort order", "الترتيب", "integer"),
  ],
  naturalKey: ["code"],
  schema: CreateWarehouseLocationSchema,
})
