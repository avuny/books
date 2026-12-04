import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { PermissionGroup } from "../types"

export type RolePermissionsFieldCopy = {
  label: string
  description?: string
  /** Shown when the catalog has no permissions. */
  empty: string
  /** Note about statements the picker keeps but cannot show (wildcards, denies). */
  advancedNote: (count: number) => string
}

/** Catalog data plus the label resolvers, injected into the permissions field. */
export type RolePermissionsOptions = {
  groups: PermissionGroup[]
  isLoading: boolean
  getResourceLabel: (resource: string) => string
  getActionLabel: (action: string) => string
}

/**
 * Mode Access section (SPEC 4.6): one row per live mode with Inherit / Allow / Deny.
 * Mode names come from the mode registry, so the caller resolves them in the active language.
 */
export type RoleModeAccessCopy = {
  title: string
  description: string
  inherit: string
  allow: string
  deny: string
  /** Accessible name of the three-way choice on one mode row. */
  choiceLabel: (mode: string) => string
  /** The state comes from a wildcard statement, which this section never writes. */
  wildcardAllow: string
  wildcardDeny: string
  modeLabel: (modeId: string) => string
  /** Turns "read:item" into the catalog's own wording, for the hints below. */
  permissionLabel: (permissionKey: string) => string
  warningModeWithoutDestination: (mode: string) => string
  warningPermissionWithoutMode: (permission: string, mode: string) => string
}

/** Localized strings shared by the create and update forms. */
export type RoleFormCopy = {
  title: string
  description: string
  name: FieldCopy
  roleDescription: FieldCopy
  permissions: RolePermissionsFieldCopy
  modeAccess: RoleModeAccessCopy
  submitLabel: string
  submittingLabel: string
}
