import { useSidebar } from "@workspace/ui/components/sidebar"
import { cn } from "@workspace/ui/lib/utils"

import { OrganizationSwitcher } from "../list/organization-switcher"
import { ModeSwitcher } from "@/features/workspace-module"

/**
 * The two controls that scope the navigation, at the head of the navigation (#1786 follow-up).
 *
 * They belong here rather than in the top bar because both answer "what am I looking at": the
 * organization decides whose data this is, the app mode decides which workspace of it is showing.
 * The top bar keeps what is about the person rather than the data - search, language, theme, the
 * user - so the two ideas stop sharing one row.
 *
 * The pair stays visible when the sidebar collapses to icons: the organization is an avatar carrying
 * the organization's initials (which is how a person recognises it at a glance), the mode an icon
 * beneath it, each with its name in the accessible label and the tooltip. Only the navigation list
 * below them collapses. On mobile the sidebar is a drawer and this is its first element, so both
 * controls are reachable before any scrolling.
 */
export function OrgSidebarIdentity({ orgId }: { orgId: string }) {
  const { state, isMobile } = useSidebar()
  const collapsed = state === "collapsed" && !isMobile

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 p-2",
        // Collapsed, the rail is 3rem and the header's own p-2 leaves this head 31px wide —
        // narrower than the 36px compact buttons, which overflowed the head (and the rail's
        // edge) instead of centring in it. Extending into the header padding spans the rail,
        // so the pair centres at icon width (#1920).
        collapsed && "-mx-2 items-center gap-1 p-1"
      )}
      data-testid="sidebar-identity"
    >
      <OrganizationSwitcher
        currentOrgId={orgId}
        compact={collapsed}
        className={collapsed ? "w-auto" : "w-full min-w-0"}
      />
      <ModeSwitcher orgId={orgId} compact={collapsed} quiet={!collapsed} />
    </div>
  )
}
