import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@workspace/ui/components/sidebar"
import { Navbar } from "@workspace/ui/blocks/layout/navbar"
import ModeSwitcherBtn from "@workspace/ui/blocks/buttons/mode-switcher-btn"

import DashboardButton from "@/components/buttons/dashboard-button"
import { HomeButton } from "@/components/buttons/home-button"
import { LanguageSwitcherButton } from "@/components/buttons/language-button"
import UserButton from "@/components/buttons/user-button"
import { SettingsSidebar } from "./settings-sidebar"

export type SettingsLayoutProps = {
  children: ReactNode
}

export function SettingsLayout({ children }: SettingsLayoutProps) {
  const { t } = useTranslation("workspace")

  return (
    <SidebarProvider toggleLabel={t("toggleSidebar")}>
      <SettingsSidebar />
      <SidebarInset className="min-w-0">
        <Navbar
          start={
            <>
              <SidebarTrigger className="-ms-1" />
              <HomeButton />
              <DashboardButton />
            </>
          }
          end={
            <>
              <UserButton />
              <ModeSwitcherBtn />
              <LanguageSwitcherButton />
            </>
          }
        />
        <main className="flex-1 overflow-auto p-6 md:p-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
