import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { PermissionGroup } from "../types"

export type RolePermissionsFieldCopy = {
  label: string
  description?: string
  /** Shown when the catalog has no permissions. */
  empty: string
  /** Note about statements the picker keeps but cannot show (wildcards, denies). */
  advancedNote: (count: number) => string
  /** The Mode Access section (#735 step b). */
  modes: RoleModeAccessCopy
}

/** One Mode Access row, localized: the field itself knows no i18n. */
export type RoleModeRowOption = {
  id: string
  label: string
  isDefault: boolean
  /** The application that offers the mode; the role editor groups rows by it (#735 item 9). */
  applicationKey: string
  /** The application's name in both locales, null when the catalog row did not carry one. */
  applicationLabel: { en: string; ar: string } | null
  versionNumber: number | null
  order: number
  /** Stored grants on a retired mode stay valid but cannot be newly granted. */
  retired: boolean
}

/** Localized strings for the Mode Access rows; the keys live in the role namespace. */
export type RoleModeAccessCopy = {
  label: string
  description: string
  /** The organization has no application assigned, so it has no modes. */
  empty: string
  /** The catalog read failed and the build's registry is being shown instead. */
  fallback: string
  retired: string
  /** Shown on a row whose mode is closed by a role-wide rule, beside the disabled Allow. */
  wildcardDeny: string
  /** Shown when the role is a global system role: its grants are shared, not this org's. */
  systemRole: string
  state: {
    inherit: string
    allow: string
    deny: string
  }
}

/** Catalog data plus the label resolvers, injected into the permissions field. */
export type RolePermissionsOptions = {
  groups: PermissionGroup[]
  isLoading: boolean
  getResourceLabel: (resource: string) => string
  getActionLabel: (action: string) => string
  /** The organization's own modes, already localized, and where the list came from (#735). */
  modes: RoleModeRowOption[]
  modeSource: "catalog" | "fallback" | null
  modesLoading: boolean
}

/** Localized strings shared by the create and update forms. */
export type RoleFormCopy = {
  title: string
  description: string
  name: FieldCopy
  roleDescription: FieldCopy
  permissions: RolePermissionsFieldCopy
  submitLabel: string
  submittingLabel: string
}
