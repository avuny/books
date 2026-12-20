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
  // The two units of a rule never change (the module refuses it): delete the rule and create another.
  unit_conversion: ["factor", "isActive"],
}

const isBlank = (v: unknown) => v === null || (typeof v === "string" && v.trim() === "")

/**
 * The fields an UPDATE row may change. A blank cell (null, empty or whitespace text) leaves the existing
 * value unchanged: an import never erases data. A value the file really carries, including false and 0, is kept.
 */
export function pickUpdatable(entity: string, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of UPDATABLE[entity] ?? []) if (input[k] !== undefined && !isBlank(input[k])) out[k] = input[k]
  return out
}
