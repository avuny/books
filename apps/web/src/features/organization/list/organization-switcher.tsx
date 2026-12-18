import { useNavigate, useLocation } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import type { OrganizationDto } from "@avuny/contracts/organization"

import { useListOrganizations } from "@/api"
import { navigateThroughLeaveGuards } from "@/features/workspace-module/lib"
import { useSelectedOrganizationContext } from "@workspace/ui/providers/selected-org-provider"
import {
  OrganizationCombobox,
  type OrganizationComboboxCopy,
} from "./organization-combobox"

type OrganizationSwitcherProps = {
  currentOrgId?: string
  className?: string
  onSelectOrganization?: (orgId: string) => void
}

export function OrganizationSwitcher({
  currentOrgId,
  className,
  onSelectOrganization,
}: OrganizationSwitcherProps) {
  const { t } = useTranslation("organization")
  const navigate = useNavigate()
  const location = useLocation()
  const { setSelectedOrganizationId } = useSelectedOrganizationContext()

  const { data, isLoading } = useListOrganizations()
  const organizations: OrganizationDto[] = data?.data?.items ?? []

  const copy: OrganizationComboboxCopy = {
    placeholder: t("list.comboboxPlaceholder"),
    searchPlaceholder: t("list.searchPlaceholder"),
    noResults: t("list.noResults"),
    createAction: t("list.createAction"),
  }

  // Switching organization leaves the current screen, so it routes through the shell leave
  // guards first (#622 slice 2): a screen holding work leaving would destroy (the #624 POS
  // cart) can refuse or settle it, and the selected organization only changes once the leave
  // is allowed. With no guard registered this is indistinguishable from switching directly.
  const handleSelect = (orgId: string) => {
    void navigateThroughLeaveGuards(
      { kind: "org-switch", target: orgId },
      () => {
        setSelectedOrganizationId(orgId)

        if (onSelectOrganization) {
          onSelectOrganization(orgId)
          return
        }

        // Preserve settings path if currently inside settings
        if (location.pathname.includes("/settings")) {
          void navigate({
            to: "/organization/$orgId/settings",
            params: { orgId },
          })
        } else {
          void navigate({
            to: "/organization/$orgId",
            params: { orgId },
          })
        }
      }
    )
  }

  const handleCreate = () => {
    void navigateThroughLeaveGuards(
      { kind: "org-switch", target: "/organization/create" },
      () => navigate({ to: "/organization/create" })
    )
  }

  return (
    <OrganizationCombobox
      organizations={organizations}
      selectedOrgId={currentOrgId}
      copy={copy}
      onSelect={handleSelect}
      onCreate={handleCreate}
      disabled={isLoading}
      className={className}
    />
  )
}
