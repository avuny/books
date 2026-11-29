import { MODULES, type PermissionKey } from "@avuny/contracts"

type ModuleKey = keyof typeof MODULES

/** Registry modules that carry the `import` or `export` action. */
export const DATA_EXCHANGE_MODULES = (Object.keys(MODULES) as ModuleKey[]).filter((key) => {
  const actions = MODULES[key].actions as Record<string, unknown>
  return "import" in actions || "export" in actions
})

/** Registry key (`item_category`) to the resource part of a permission key (`item-category`). */
export const permissionResource = (entityKey: string) => entityKey.replace(/_/g, "-")

export const importKey = (entityKey: string) => `import:${permissionResource(entityKey)}` as PermissionKey
export const exportKey = (entityKey: string) => `export:${permissionResource(entityKey)}` as PermissionKey
