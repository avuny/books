import { useTranslation } from "react-i18next"

import { usePermissionLabels } from "../lib"
import { usePermissionGroups, useRoleModeCatalog } from "../role-api"
import type { RoleFormCopy, RolePermissionsOptions } from "./role-form-types"

/** Builds the localized strings for the create or update form. */
export function useRoleFormCopy(mode: "create" | "update"): RoleFormCopy {
  const { t } = useTranslation("role")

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
      modes: {
        label: t("modeAccess.title"),
        description: t("modeAccess.description"),
        empty: t("modeAccess.empty"),
        fallback: t("modeAccess.fallback"),
        retired: t("modeAccess.retired"),
        wildcardDeny: t("modeAccess.wildcardDeny"),
        systemRole: t("modeAccess.systemRole"),
        state: {
          inherit: t("modeAccess.states.inherit"),
          allow: t("modeAccess.states.allow"),
          deny: t("modeAccess.states.deny"),
        },
      },
    },
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}

/** Permission catalog + localized labels for the permissions field. */
export function useRolePermissionsOptions(orgId: string): RolePermissionsOptions {
  const { i18n } = useTranslation("role")
  const { groups, isLoading } = usePermissionGroups()
  const { getResourceLabel, getActionLabel } = usePermissionLabels()
  const modes = useRoleModeCatalog(orgId)

  const language = i18n.language.startsWith("ar") ? "ar" : "en"

  return {
    groups,
    isLoading,
    getResourceLabel,
    getActionLabel,
    modes: modes.modes.map((m) => ({
      id: m.id,
      label: m.label[language] ?? m.label.en,
      isDefault: m.isDefault,
      applicationKey: m.applicationKey,
      applicationLabel: m.applicationLabel,
      versionNumber: m.versionNumber,
      order: m.order,
      retired: m.retired,
    })),
    // A failed read is not an empty catalog: the screen has to say the list could not be read
    // rather than tell an editor the organization owns no modes, which would invite it to strip
    // grants on the next save. The hook already reports "fallback" for a read that failed or a
    // payload it could not read, so this only carries that through.
    modeSource: modes.modeSource,
    modesLoading: modes.isLoading,
  }
}
