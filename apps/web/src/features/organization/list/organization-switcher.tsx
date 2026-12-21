import { useNavigate, useLocation } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Building2Icon, CheckIcon, PlusCircleIcon } from "lucide-react"
import type { OrganizationDto } from "@avuny/contracts/organization"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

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
  /**
   * Render the organization as an avatar instead of a search field, for the collapsed sidebar
   * (#1786 follow-up). The initials are the organization's identity at icon width, the name stays in
   * the accessible label and the tooltip, and the menu holds the same switch and create actions as
   * the expanded combobox - one implementation of switching, two shapes.
   */
  compact?: boolean
}

/** Up to two initials, so an icon-sized control still says which organization it is. */
const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "•"
  const letters = words.slice(0, 2).map((word) => word[0] ?? "")
  return letters.join("").toUpperCase()
}

export function OrganizationSwitcher({
  currentOrgId,
  className,
  onSelectOrganization,
  compact = false,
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

  if (compact) {
    const current = organizations.find((org) => org.id === currentOrgId)
    const label = current?.name ?? copy.placeholder
    return (
      <div className={className}>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 rounded-lg bg-muted/60 text-xs font-semibold"
                aria-label={label}
                title={label}
                data-testid="org-switcher-compact"
              >
                {initialsOf(label)}
              </Button>
            }
          />
          <DropdownMenuContent
            align="start"
            className="max-w-(--available-width) min-w-56"
          >
            <DropdownMenuLabel>{copy.placeholder}</DropdownMenuLabel>
            <DropdownMenuGroup>
              {organizations.map((org) => (
                <DropdownMenuItem
                  key={org.id}
                  onClick={() => handleSelect(org.id)}
                >
                  <Building2Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate">{org.name}</span>
                  {org.id === currentOrgId ? (
                    <CheckIcon className="ms-auto size-4 shrink-0" />
                  ) : null}
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem onClick={handleCreate}>
                <PlusCircleIcon className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 truncate">{copy.createAction}</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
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
