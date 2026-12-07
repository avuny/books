import { useState, type ReactNode } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Menu, ShieldCheck, X } from "lucide-react"

import { Button, buttonVariants } from "@workspace/ui/components/button"

import { usePlatformLogout, getPlatformMeQueryKey } from "@/api"

import { useCurrentAdmin } from "./use-current-admin"

type PlatformShellProps = {
  children: ReactNode
}

/**
 * One nav entry: the route, the permission that shows it and its label key (PA-R7).
 * `as const` keeps each label key a literal, so `t()` still type-checks against the resource keys.
 */
const NAV_ITEMS = [
  { to: "/dashboard", permission: "read:platform-dashboard", labelKey: "shell.nav.dashboard" },
  { to: "/admins", permission: "read:platform-admin", labelKey: "shell.nav.admins" },
  { to: "/roles", permission: "read:platform-role", labelKey: "shell.nav.roles" },
  { to: "/plans", permission: "read:platform-plan", labelKey: "shell.nav.plans" },
  {
    to: "/business-applications",
    permission: "read:platform-business-application",
    labelKey: "shell.nav.businessApplications",
  },
  {
    to: "/organizations",
    permission: "read:platform-organization",
    labelKey: "shell.nav.organizations",
  },
  { to: "/users", permission: "read:platform-user", labelKey: "shell.nav.users" },
  {
    to: "/gateways",
    permission: "read:platform-payment-provider",
    labelKey: "shell.nav.gateways",
  },
  {
    to: "/subscriptions",
    permission: "read:platform-subscription",
    labelKey: "shell.nav.subscriptions",
  },
  {
    to: "/payments",
    permission: "read:platform-payment",
    labelKey: "shell.nav.payments",
  },
  { to: "/audit", permission: "read:platform-audit", labelKey: "shell.nav.audit" },
  {
    to: "/templates",
    permission: "read:platform-template",
    labelKey: "shell.nav.templates",
  },
  { to: "/jobs", permission: "read:platform-job", labelKey: "shell.nav.jobs" },
  {
    to: "/registry",
    permission: "read:platform-permission-catalog",
    labelKey: "shell.nav.registry",
  },
  {
    to: "/role-defaults",
    permission: "read:platform-permission-catalog",
    labelKey: "shell.nav.roleDefaults",
  },
] as const

/**
 * The signed-in frame: app name, permission-gated nav (PA-R7, the server is
 * still the authority), the admin's name and sign out.
 *
 * Two shapes, because fourteen links do not fit everywhere. From `md` up the nav sits on one row
 * next to the app name and scrolls sideways rather than wrapping, so a page that renders narrower
 * than the viewport cannot push the links onto a second row or draw the header border through
 * them. Below `md` the links move behind a menu control, so a phone shows the app name, the
 * control and the page instead of a column of links (#1004, #1005).
 */
export function PlatformShell({ children }: PlatformShellProps) {
  const { t } = useTranslation("platform-admin")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { admin, hasPermission } = useCurrentAdmin()
  const logoutMutation = usePlatformLogout()
  const [signingOut, setSigningOut] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await logoutMutation.mutateAsync()
    } finally {
      queryClient.removeQueries({ queryKey: getPlatformMeQueryKey() })
      await navigate({ to: "/sign-in" })
    }
  }

  const items = NAV_ITEMS.filter((item) => hasPermission(item.permission))

  return (
    <div className="flex min-h-svh w-full flex-col bg-background">
      <header
        className="sticky top-0 z-20 w-full border-b border-border bg-background"
        onKeyDown={(event) => {
          if (event.key === "Escape") setMenuOpen(false)
        }}
      >
        <div className="flex w-full items-center gap-3 px-4 py-2 md:px-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-sm font-semibold text-foreground"
          >
            <ShieldCheck className="size-4 text-primary" />
            {t("shell.appName")}
          </Link>

          <nav className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex">
            {items.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "whitespace-nowrap",
                })}
              >
                {t(item.labelKey)}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2 md:gap-3">
            <span className="hidden text-sm text-muted-foreground lg:inline">
              {admin?.name}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              {signingOut ? t("shell.signingOut") : t("shell.signOut")}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-expanded={menuOpen}
              aria-controls="platform-nav"
              aria-label={menuOpen ? t("shell.closeMenu") : t("shell.openMenu")}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </Button>
          </div>
        </div>

        {menuOpen ? (
          <nav
            id="platform-nav"
            className="flex flex-col gap-1 border-t border-border px-4 py-2 md:hidden"
          >
            {items.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "w-full justify-start",
                })}
              >
                {t(item.labelKey)}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-6">{children}</main>
    </div>
  )
}
