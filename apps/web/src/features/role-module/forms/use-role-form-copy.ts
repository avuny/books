import { useTranslation } from "react-i18next"

import { APP_MODES, MODE_RESOURCE } from "@avuny/contracts"

import { usePermissionLabels } from "../lib"
import { usePermissionGroups } from "../role-api"
import type {
  RoleFormCopy,
  RoleModeAccessCopy,
  RolePermissionsOptions,
} from "./role-form-types"

/** Builds the localized strings for the create or update form. */
export function useRoleFormCopy(mode: "create" | "update"): RoleFormCopy {
  const { t, i18n } = useTranslation("role")
  const { getResourceLabel, getActionLabel } = usePermissionLabels()
  const language = i18n.language?.startsWith("ar") ? "ar" : "en"

  const modeAccess: RoleModeAccessCopy = {
    title: t("modeAccess.title"),
    description: t("modeAccess.description"),
    inherit: t("modeAccess.inherit"),
    allow: t("effects.allow"),
    deny: t("effects.deny"),
    choiceLabel: (mode) => t("modeAccess.choiceLabel", { mode }),
    wildcardAllow: t("modeAccess.wildcardAllow"),
    wildcardDeny: t("modeAccess.wildcardDeny"),
    modeLabel: (modeId) => {
      const def = APP_MODES.find((entry) => entry.id === modeId)
      return def ? def.label[language] : modeId
    },
    permissionLabel: (permissionKey) => {
      const [action, resource] = permissionKey.split(":")
      return `${getActionLabel(action ?? "")} · ${getResourceLabel(resource ?? "")}`
    },
    warningModeWithoutDestination: (mode) =>
      t("modeAccess.warning.mode_without_destination", { mode }),
    warningPermissionWithoutMode: (permission, mode) =>
      t("modeAccess.warning.permission_without_mode", { permission, mode }),
  }

  return {
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
    },
    roleDescription: {
      label: t("fields.description.label"),
      placeholder: t("fields.description.placeholder"),
    },
    permissions: {
      label: t("fields.permissions.label"),
      description: t("fields.permissions.description"),
      empty: t("fields.permissions.empty"),
      advancedNote: (count) => t("fields.permissions.advancedNote", { count }),
    },
    modeAccess,
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}

/** Permission catalog + localized labels for the permissions field. */
export function useRolePermissionsOptions(): RolePermissionsOptions {
  const { groups, isLoading } = usePermissionGroups()
  const { getResourceLabel, getActionLabel } = usePermissionLabels()

  // Mode grants are edited in the Mode Access section, per mode. The generic grid would offer a
  // single wildcard row for the same resource, so it is left out here (SPEC 4.6).
  const businessGroups = groups.filter((group) => group.resource !== MODE_RESOURCE)

  return {
    groups: businessGroups,
    isLoading,
    getResourceLabel,
    getActionLabel,
  }
}
