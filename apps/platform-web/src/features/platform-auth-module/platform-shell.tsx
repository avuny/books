import { useState, type ReactNode } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ShieldCheck } from "lucide-react"

import { Button, buttonVariants } from "@workspace/ui/components/button"

import { usePlatformLogout, getPlatformMeQueryKey } from "@/api"

import { useCurrentAdmin } from "./use-current-admin"

type PlatformShellProps = {
  children: ReactNode
}

/**
 * The signed-in frame: app name, permission-gated nav (PA-R7, the server is
 * still the authority), the admin's name and sign out.
 */
export function PlatformShell({ children }: PlatformShellProps) {
  const { t } = useTranslation("platform-admin")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { admin, hasPermission } = useCurrentAdmin()
  const logoutMutation = usePlatformLogout()
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await logoutMutation.mutateAsync()
    } finally {
      queryClient.removeQueries({ queryKey: getPlatformMeQueryKey() })
      await navigate({ to: "/sign-in" })
    }
  }

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex items-center gap-6 border-b border-border px-6 py-3">
        <Link
          to="/"
          className="flex items-center gap-2 text-sm font-semibold text-foreground"
        >
          <ShieldCheck className="size-4 text-primary" />
          {t("shell.appName")}
        </Link>

        <nav className="flex flex-wrap items-center gap-1">
          {hasPermission("read:platform-dashboard") && (
            <Link
              to="/dashboard"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.dashboard")}
            </Link>
          )}
          {hasPermission("read:platform-admin") && (
            <Link
              to="/admins"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.admins")}
            </Link>
          )}
          {hasPermission("read:platform-role") && (
            <Link
              to="/roles"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.roles")}
            </Link>
          )}
          {hasPermission("read:platform-plan") && (
            <Link
              to="/plans"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.plans")}
            </Link>
          )}
          {hasPermission("read:platform-business-application") && (
            <Link
              to="/business-applications"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.businessApplications")}
            </Link>
          )}
          {hasPermission("read:platform-organization") && (
            <Link
              to="/organizations"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.organizations")}
            </Link>
          )}
          {hasPermission("read:platform-user") && (
            <Link
              to="/users"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.users")}
            </Link>
          )}
          {hasPermission("read:platform-payment-provider") && (
            <Link
              to="/gateways"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.gateways")}
            </Link>
          )}
          {hasPermission("read:platform-subscription") && (
            <Link
              to="/subscriptions"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.subscriptions")}
            </Link>
          )}
          {hasPermission("read:platform-payment") && (
            <Link
              to="/payments"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.payments")}
            </Link>
          )}
          {hasPermission("read:platform-audit") && (
            <Link
              to="/audit"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.audit")}
            </Link>
          )}
          {hasPermission("read:platform-template") && (
            <Link
              to="/templates"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.templates")}
            </Link>
          )}
          {hasPermission("read:platform-job") && (
            <Link
              to="/jobs"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.jobs")}
            </Link>
          )}
          {hasPermission("read:platform-permission-catalog") && (
            <Link
              to="/registry"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.registry")}
            </Link>
          )}
          {hasPermission("read:platform-permission-catalog") && (
            <Link
              to="/role-defaults"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("shell.nav.roleDefaults")}
            </Link>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-muted-foreground">{admin?.name}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? t("shell.signingOut") : t("shell.signOut")}
          </Button>
        </div>
      </header>

      <main className="flex-1 px-6 py-6">{children}</main>
    </div>
  )
}
