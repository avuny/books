import { Link, useLocation } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { SettingsIcon, UserIcon } from "lucide-react"

import {
  AppSidebar,
  SidebarBrand,
} from "@workspace/ui/blocks/app-sidebar"
import type {
  Direction,
  NavLinkComponent,
  NavSection,
} from "@workspace/ui/blocks/app-sidebar/types"
import { ROUTES } from "@/features/routes"

const RouterNavLink: NavLinkComponent = ({ href, children, ...rest }) => (
  <Link to={href} {...rest}>
    {children}
  </Link>
)

export function SettingsSidebar() {
  const { t, i18n } = useTranslation("user")
  const location = useLocation()
  const dir = (i18n.dir?.() ?? "ltr") as Direction

  const sections: readonly NavSection[] = [
    {
      id: "settings-section",
      label: t("settings.sections.settings"),
      items: [
        {
          id: "personal-information",
          label: t("settings.nav.personalInfo"),
          icon: <UserIcon className="size-4" />,
          href: ROUTES.user.settings,
        },
      ],
    },
  ]

  const header = (
    <SidebarBrand icon={SettingsIcon} label={t("settings.header")} />
  )

  return (
    <AppSidebar
      sections={sections}
      header={header}
      currentPath={location.pathname}
      linkComponent={RouterNavLink}
      dir={dir}
      navLabel={t("settings.sidebarLabel")}
    />
  )
}
