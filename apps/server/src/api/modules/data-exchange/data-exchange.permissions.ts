import { MODULES, type PermissionKey, type ProductModuleKey } from "@avuny/contracts"

type ModuleKey = keyof typeof MODULES

/** Registry modules that carry the `import` or `export` action. */
export const DATA_EXCHANGE_MODULES = (Object.keys(MODULES) as ModuleKey[]).filter((key) => {
  const actions = MODULES[key].actions as Record<string, unknown>
  return "import" in actions || "export" in actions
})

/** Registry key (`item_category`) to the resource part of a permission key (`item-category`). */
/**
 * Import entities that are not registry modules. They are guarded by the key of the module that owns
 * the data: opening balances need `import:accounting` (and the route adds `create:accounting`).
 */
export const ALIAS_ENTITIES: Readonly<Record<string, string>> = { opening_balance: "accounting", journal_entry: "accounting", item_opening_stock: "item" }

export const permissionResource = (entityKey: string) => (ALIAS_ENTITIES[entityKey] ?? entityKey).replace(/_/g, "-")

export const importKey = (entityKey: string) => `import:${permissionResource(entityKey)}` as PermissionKey
export const exportKey = (entityKey: string) => `export:${permissionResource(entityKey)}` as PermissionKey

/**
 * The commercial suite (product module) that owns an entity's data, or undefined when the entity has no
 * registry module. Aliases resolve first, so `journal_entry` is accounting and `item_opening_stock` is
 * inventory, the same way their permission keys do.
 */
export const entitySuite = (entityKey: string): ProductModuleKey | undefined =>
  (MODULES as Record<string, { product: ProductModuleKey } | undefined>)[ALIAS_ENTITIES[entityKey] ?? entityKey]?.product
