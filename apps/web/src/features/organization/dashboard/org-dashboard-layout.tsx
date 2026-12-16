import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"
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
import { OrganizationSwitcher } from "../list/organization-switcher"
import { BillingBanner } from "@/features/billing-module"
import { ModeSwitcher } from "@/features/workspace-module"
import { OrgDashboardSidebar } from "./org-dashboard-sidebar"
import { OrgSidebarSettledMarker } from "../org-sidebar-settled-marker"

export type OrgDashboardLayoutProps = {
  orgId: string
  children: ReactNode
}

export function OrgDashboardLayout({
  orgId,
  children,
}: OrgDashboardLayoutProps) {
  return (
    <SidebarProvider>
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
              <ModeSwitcher orgId={orgId} />
              <OrganizationSwitcher
                currentOrgId={orgId}
                className="max-w-full min-w-0"
              />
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
