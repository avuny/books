import type {
  CreateRoleInput,
  PermissionStatementDto,
  RoleDto,
  RoleListItemDto,
  UpdateRoleInput,
} from "@avuny/contracts"

export type {
  CreateRoleInput,
  PermissionStatementDto,
  RoleDto,
  RoleListItemDto,
  UpdateRoleInput,
}

/** One catalog resource and the actions a role can be granted on it. */
export type PermissionGroup = {
  resource: string
  actions: string[]
}

export type RoleScope = "all" | "system" | "custom"

/** One mode the organization may grant, as the editor needs it. */
export type RoleModeOption = {
  id: string
  label: { en: string; ar: string }
  isDefault: boolean
  applicationKey: string
  versionNumber: number | null
  order: number
  /** Stored grants on a retired id stay valid but cannot be newly granted. */
  retired: boolean
}

/** The organization's mode catalog, with the source that answered it. */
export type RoleModeCatalog = {
  modes: RoleModeOption[]
  /** `catalog` = the organization's assignments answered; `fallback` = the read failed. */
  modeSource: "catalog" | "fallback"
}
