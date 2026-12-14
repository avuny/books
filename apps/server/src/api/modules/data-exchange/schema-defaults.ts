import { getDescriptor } from "./descriptors/index.js"

/**
 * The create input with the module schema's defaults applied (`type: "physical"` for a warehouse,
 * `method` and `days` for a payment term, `isInventoryTracked` for an item). The staged row carries
 * only the mapped columns, and these services expect a parsed input, so a column the file does not
 * have must come from the schema default, not be left undefined (a warehouse insert without `type`
 * hits the NOT NULL column; an item with opening stock and no track-inventory column is refused
 * with ITEM_OPENING_STOCK_NOT_TRACKED because the service checks the flag before the insert).
 */
export const withSchemaDefaults = (entity: string, input: Record<string, unknown>): never => {
  const checked = getDescriptor(entity)?.validate(input)
  return (checked && checked.ok ? checked.value : input) as never
}
