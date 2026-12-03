/** Fields an import may change on an existing record. Immutable fields (type, normal balance) are left out. */
export const UPDATABLE: Record<string, readonly string[]> = {
  unit: ["name", "symbol"],
  customer: ["displayName", "legalName", "taxNumber", "website", "notes"],
  vendor: ["displayName", "legalName", "taxNumber", "website", "notes"],
  item: ["name", "sku", "barcode", "description", "categoryId", "sellingPrice", "reorderPoint", "isReturnable", "isActive"],
  item_category: ["name", "description", "parentId"],
  payment_term: ["name", "method", "days"],
  accounting: ["code", "name", "description", "parentId", "allowPosting"],
  warehouse: ["code", "name", "description", "addressLine", "city", "region", "postalCode", "countryCode"],
}
