// Composition only: workspace response + strings wired into the shell frames.
import type { MouseEvent, ReactNode } from "react"
import { Link, useLocation, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Settings2Icon } from "lucide-react"

import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@workspace/ui/components/sidebar"
import { Navbar } from "@workspace/ui/blocks/layout/navbar"
import ModeSwitcherBtn from "@workspace/ui/blocks/buttons/mode-switcher-btn"
import { buttonVariants } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

import DashboardButton from "@/components/buttons/dashboard-button"
import { HomeButton } from "@/components/buttons/home-button"
import { LanguageSwitcherButton } from "@/components/buttons/language-button"
import { UserButtonContainer } from "@/components/buttons/user-button"
import { BillingBanner } from "@/features/billing-module"
import { ROUTES } from "@/features/routes"
import {
  bypassesLeaveGuards,
  modeFrameState,
  routeModeState,
  navigateThroughLeaveGuards,
  orgRelativePath,
} from "@/features/workspace-module/lib"
import { ModeSwitcher } from "@/features/workspace-module/components/mode-switcher"
import {
  PosFrameView,
  type PosFrameDestination,
} from "@/features/workspace-module/components/pos-frame-view"
import { useOnlineStatus } from "@/features/workspace-module/components/use-online-status"
import { useRequestedMode } from "@/features/workspace-module/components/use-requested-mode"
import { useModeWorkspace } from "@/features/workspace-module/workspace-api"
import { OrgDashboardSidebar } from "./org-dashboard-sidebar"
import { OrgSidebarSettledMarker } from "../org-sidebar-settled-marker"

export type OrgDashboardLayoutProps = {
  orgId: string
  children: ReactNode
}

function resolveDestinationHref(orgId: string, path: string): string {
  if (!path || path === "/") return `/organization/${orgId}`
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  return `/organization/${orgId}${cleanPath}`
}

/**
 * The organization shell. Standard modes render the sidebar tree unchanged;
 * when the active mode's layout is `pos` (#624 shell slice 1) the register
 * gets the specialised POS frame instead — mode name, its destinations, a
 * connectivity status and the mode switcher as the exit, with the billing
 * banner and the person controls (user, theme, language) kept so the
 * cashier is never trapped. Home/Dashboard/settings-link/sidebar-trigger
 * are dropped in the frame: that is the point of it. Org settings routes
 * bypass this layout entirely, so they always escape the frame.
 *
 * The workspace query is the same shared derivation the switcher, sidebar
 * and settled marker run, so React Query dedupes it — joining that set adds
 * no request. While it is pending, or when it errors, the standard tree
 * renders (the sidebar skeletons internally): a POS-selected member sees a
 * standard→POS swap on settle, the same class of swap the sidebar already
 * does legacy→mode, and no frame is ever invented from missing data.
 */
export function OrgDashboardLayout({
  orgId,
  children,
}: OrgDashboardLayoutProps) {
  const { t } = useTranslation("workspace")
  const location = useLocation()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const mode = useRequestedMode(orgId)
  const workspace = useModeWorkspace(orgId, mode.requested.mode, {
    enabled: mode.ready,
  })
  const data = workspace.isError ? undefined : workspace.data
  const relPath = orgRelativePath(location.pathname, orgId) ?? ""
  const frame = modeFrameState(
    data,
    routeModeState(
      data,
      relPath,
      // Only an explicit ?mode= entry counts (#624): a saved or server-default
      // POS selection on a shell route stays standard (#1866).
      mode.requested.source === "url" ? mode.requested.mode : undefined
    )
  )

  if (frame.frame === "pos") {
    const items = frame.sections.flatMap((section) =>
      section.items.map((item, index) => ({
        ...item,
        key: `${section.key}-${item.key}-${index}`,
      }))
    )
    // The longest unlocked destination route containing this page is the
    // current one, so `/pos-sales/new` names the terminal, not the history
    // list that also prefixes it. A locked signpost is never current.
    const activeRoute = items
      .filter((item) => !item.locked)
      .map((item) => item.route)
      .filter(
        (route) =>
          route === relPath ||
          (route !== "/" && relPath.startsWith(`${route}/`))
      )
      .sort((a, b) => b.length - a.length)[0]
    const destinations: PosFrameDestination[] = items.map((item) =>
      item.locked
        ? {
            key: item.key,
            label: item.label,
            // A plan-excluded destination is a signpost to the modules
            // screen, exactly like the sidebar's; it never opens the page.
            href: `${ROUTES.app.settings(orgId)}/modules`,
            locked: true,
            badge: item.locked.plan ?? t("locked"),
          }
        : {
            key: item.key,
            label: item.label,
            href: resolveDestinationHref(orgId, item.route),
            active: item.route === activeRoute,
          }
    )

    // Frame destinations route through the shell leave guards exactly like
    // sidebar links (#622 slice 2): a screen holding work leaving would
    // destroy — the POS cart — registers a guard and can refuse or settle
    // it first. Modified clicks keep plain-link behaviour.
    const navigateDestination = (
      href: string,
      event: MouseEvent<HTMLAnchorElement>
    ) => {
      if (bypassesLeaveGuards(event)) return
      event.preventDefault()
      void navigateThroughLeaveGuards(
        { kind: "sidebar-navigation", target: href },
        () => navigate({ to: href })
      )
    }

    return (
      <>
        {/* Kept in both frames: captures wait for the settled marker. */}
        <OrgSidebarSettledMarker orgId={orgId} />
        <PosFrameView
          copy={{ navLabel: t("posFrameNav").replace("{mode}", frame.label) }}
          modeLabel={frame.label}
          destinations={destinations}
          exitControl={<ModeSwitcher orgId={orgId} />}
          statusSlot={online ? t("posFrameOnline") : t("posFrameOffline")}
          personControls={
            <>
              <UserButtonContainer />
              <ModeSwitcherBtn />
              <LanguageSwitcherButton />
            </>
          }
          banner={<BillingBanner orgId={orgId} />}
          onNavigateDestination={navigateDestination}
        >
          {children}
        </PosFrameView>
      </>
    )
  }

  return (
    <SidebarProvider toggleLabel={t("toggleSidebar")}>
      <OrgDashboardSidebar orgId={orgId} />
      <OrgSidebarSettledMarker orgId={orgId} />
      <SidebarInset className="min-w-0">
        <Navbar
          className="h-auto min-h-17.5 flex-wrap"
          start={
            <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
              <SidebarTrigger className="-ms-1" />
              <HomeButton />
              <DashboardButton />
            </div>
          }
          end={
            <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
              <Link
                to="/organization/$orgId/settings"
                params={{ orgId }}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "icon" }),
                  "size-8 text-muted-foreground hover:text-foreground"
                )}
                title="Organization settings"
              >
                <Settings2Icon className="size-4" />
                <span className="sr-only">Organization settings</span>
              </Link>
              <UserButtonContainer />
              <ModeSwitcherBtn />
              <LanguageSwitcherButton />
            </div>
          }
        />
        <BillingBanner orgId={orgId} />
        {/* tabIndex={0}: this <main> is the scroll container (overflow-auto); axe `scrollable-region-focusable` requires a scrollable region to be keyboard-focusable. */}
        <main className="flex-1 overflow-auto p-6 md:p-8" tabIndex={0}>
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
