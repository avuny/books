import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ChevronLeft, ChevronRight, Menu, ShieldCheck, X } from "lucide-react"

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
  {
    to: "/dashboard",
    permission: "read:platform-dashboard",
    labelKey: "shell.nav.dashboard",
  },
  {
    to: "/settings",
    permission: "read:platform-settings",
    labelKey: "shell.nav.settings",
  },
  {
    to: "/admins",
    permission: "read:platform-admin",
    labelKey: "shell.nav.admins",
  },
  {
    to: "/roles",
    permission: "read:platform-role",
    labelKey: "shell.nav.roles",
  },
  {
    to: "/plans",
    permission: "read:platform-plan",
    labelKey: "shell.nav.plans",
  },
  { to: "/site", permission: "read:platform-site", labelKey: "shell.nav.site" },
  {
    to: "/site/matrix",
    permission: "read:platform-site",
    labelKey: "shell.nav.siteMatrix",
  },
  {
    to: "/business-applications",
    permission: "read:platform-business-application",
    labelKey: "shell.nav.businessApplications",
  },
  {
    to: "/app-types",
    permission: "read:platform-app-type",
    labelKey: "shell.nav.appTypes",
  },
  {
    to: "/organizations",
    permission: "read:platform-organization",
    labelKey: "shell.nav.organizations",
  },
  {
    to: "/users",
    permission: "read:platform-user",
    labelKey: "shell.nav.users",
  },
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
  {
    to: "/audit",
    permission: "read:platform-audit",
    labelKey: "shell.nav.audit",
  },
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
  {
    to: "/site/versions",
    permission: "read:platform-site",
    labelKey: "shell.nav.publish",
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
  const navRef = useRef<HTMLElement>(null)
  const [navOverflow, setNavOverflow] = useState({ left: false, right: false })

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

  /**
   * The desktop nav is one row and scrolls sideways (#1004). A strip that scrolls with no cue hides
   * a destination instead of revealing it (#1008), so the ends fade and a chevron appears only while
   * there is something to scroll to in that direction. Nothing is ever unreachable and no label is
   * shrunk to make it fit.
   */
  const scrollNav = (direction: 1 | -1) => {
    const el = navRef.current
    if (!el) return
    el.scrollBy({ left: direction * Math.max(160, el.clientWidth * 0.6) })
  }

  useEffect(() => {
    const el = navRef.current
    if (!el) return

    /**
     * Ask whether a destination is out of sight, not whether the strip has pixels left over: the
     * divider between the links and the admin name is not a destination, and a chevron for a
     * clipped divider at 1440 would say something is missing when nothing is.
     */
    const update = () => {
      const strip = el.getBoundingClientRect()
      const links = el.querySelectorAll<HTMLElement>("a")
      const first = links[0]
      const last = links[links.length - 1]
      // Six pixels of slack for sub-pixel rounding: a link that is off by half a pixel is not a
      // destination anyone is missing, and a chevron for that looks like a bug.
      setNavOverflow({
        left: first
          ? first.getBoundingClientRect().left < strip.left - 6
          : false,
        right: last
          ? last.getBoundingClientRect().right > strip.right + 6
          : false,
      })
    }

    update()
    el.addEventListener("scroll", update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(el)
    window.addEventListener("resize", update)

    // Measure again after the first paint and once the webfonts land: the row is wider or narrower
    // afterwards, and the box itself does not change size, so no ResizeObserver fires for either.
    let cancelled = false
    const frame = requestAnimationFrame(update)
    const settle = setTimeout(update, 300)
    void document.fonts?.ready.then(() => {
      if (!cancelled) update()
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      clearTimeout(settle)
      el.removeEventListener("scroll", update)
      observer.disconnect()
      window.removeEventListener("resize", update)
    }
  }, [items.length])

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

          <div className="relative hidden min-w-0 flex-1 items-center md:flex">
            {navOverflow.left ? (
              <>
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-7 z-10 w-10 bg-gradient-to-r from-background to-transparent"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute inset-y-0 left-0 z-20 h-full w-7 rounded-none bg-background"
                  aria-label={t("shell.scrollNavLeft")}
                  onClick={() => scrollNav(-1)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
              </>
            ) : null}

            <nav
              ref={navRef}
              className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
              aria-label={t("shell.navLabel")}
            >
              {items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    // A little tighter than the default `sm` padding: fourteen destinations have to
                    // fit one row at 1440 without touching the label size (#1008).
                    className: "px-2 whitespace-nowrap",
                  })}
                >
                  {t(item.labelKey)}
                </Link>
              ))}
            </nav>

            {navOverflow.right ? (
              <>
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 right-7 z-10 w-10 bg-gradient-to-l from-background to-transparent"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute inset-y-0 right-0 z-20 h-full w-7 rounded-none bg-background"
                  aria-label={t("shell.scrollNavRight")}
                  onClick={() => scrollNav(1)}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </>
            ) : null}
          </div>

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
              {menuOpen ? (
                <X className="size-4" />
              ) : (
                <Menu className="size-4" />
              )}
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
