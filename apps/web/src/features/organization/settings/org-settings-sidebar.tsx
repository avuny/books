import { Link, useLocation } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import {
  BoxesIcon,
  Building2Icon,
  CreditCardIcon,
  LayoutGridIcon,
  SettingsIcon,
  ToggleRightIcon,
} from "lucide-react"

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

export function OrgSettingsSidebar({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("organization")
  const location = useLocation()
  const dir = (i18n.dir?.() ?? "ltr") as Direction

  const sections: readonly NavSection[] = [
    {
      id: "org-settings-section",
      label: t("settings.sections.settings"),
      items: [
        {
          id: "organization-info",
          label: t("settings.nav.information"),
          icon: <Building2Icon className="size-4" />,
          href: ROUTES.app.settings(orgId),
        },
        {
          id: "organization-billing",
          label: t("settings.nav.billing"),
          icon: <CreditCardIcon className="size-4" />,
          href: `${ROUTES.app.settings(orgId)}/billing`,
        },
        {
          id: "organization-features",
          label: t("settings.nav.features"),
          icon: <ToggleRightIcon className="size-4" />,
          href: `${ROUTES.app.settings(orgId)}/features`,
        },
        {
          id: "organization-modules",
          label: t("settings.nav.modules"),
          icon: <BoxesIcon className="size-4" />,
          href: `${ROUTES.app.settings(orgId)}/modules`,
        },
        {
          id: "organization-application",
          label: t("settings.nav.application"),
          icon: <LayoutGridIcon className="size-4" />,
          href: `${ROUTES.app.settings(orgId)}/application`,
        },
      ],
    },
  ]

  const header = (
    <SidebarBrand icon={SettingsIcon} label={t("settings.header")} />
  )

  // The capture settled marker (#1157) lives in OrgSettingsLayout, not
  // here: on mobile this sidebar is an unopened Sheet and never mounts.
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
