"use client"

import { ChevronDown, Globe, Menu, Moon, Sun, X } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { getButtonVariantClass } from "@/lib/theme"
import type { DesignSettingsData, HeaderConfigData, Locale, SiteSettingsData } from "@/types/cms"

import { useTheme } from "./ThemeProvider"

function localizeHref(href: string, locale: Locale): string {
  if (!href.startsWith("/")) return href
  if (href === "/en" || href === "/ar" || href.startsWith("/en/") || href.startsWith("/ar/")) {
    return href
  }
  return `/${locale}${href === "/" ? "" : href}`
}

export function SiteHeader({
  locale,
  site,
  header,
  design,
}: {
  locale: Locale
  site: SiteSettingsData
  header: HeaderConfigData
  design: DesignSettingsData
}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname() || `/${locale}`
  const { resolved, toggle } = useTheme()

  const otherLocale: Locale = locale === "en" ? "ar" : "en"
  const switchedPath = pathname.replace(/^\/(en|ar)(?=\/|$)/, `/${otherLocale}`) || `/${otherLocale}`

  return (
    <header
      className={`${
        header.sticky !== false ? "sticky top-0 z-40" : "relative z-40"
      } border-b border-[var(--avuny-border)] bg-[var(--avuny-bg)]/90 backdrop-blur-md`}
    >
      {site.announcementBar?.enabled && site.announcementBar.text ? (
        <div className="bg-[var(--avuny-accent)] px-4 py-2 text-center text-xs font-medium text-white">
          {site.announcementBar.href ? (
            <Link href={localizeHref(site.announcementBar.href, locale)} className="underline underline-offset-4">
              {site.announcementBar.text}
            </Link>
          ) : (
            <span>{site.announcementBar.text}</span>
          )}
        </div>
      ) : null}

      <div className="mx-auto flex h-16 max-w-[var(--avuny-max-width)] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          href={`/${locale}`}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--avuny-text)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--avuny-accent)] text-sm font-bold text-white">
            A
          </span>
          <span>{site.siteName}</span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {(header.navItems ?? []).map((item) => {
            const hasChildren = (item.children?.length ?? 0) > 0
            if (!hasChildren) {
              return (
                <Link
                  key={item.href + item.label}
                  href={localizeHref(item.href, locale)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--avuny-muted)] transition-colors hover:bg-[var(--avuny-surface)] hover:text-[var(--avuny-text)]"
                >
                  {item.label}
                </Link>
              )
            }
            return (
              <div key={item.href + item.label} className="group relative">
                <Link
                  href={localizeHref(item.href, locale)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-[var(--avuny-muted)] transition-colors hover:bg-[var(--avuny-surface)] hover:text-[var(--avuny-text)]"
                >
                  <span>{item.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                </Link>
                <div className="pointer-events-none invisible absolute start-0 top-full w-72 pt-2 opacity-0 transition-all duration-150 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100">
                  <div className="rounded-xl border border-[var(--avuny-border)] bg-[var(--avuny-bg)] p-2 shadow-xl">
                    {item.children?.map((child) => (
                      <Link
                        key={child.href + child.label}
                        href={localizeHref(child.href, locale)}
                        className="block rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-[var(--avuny-surface)]"
                      >
                        <div className="text-sm font-medium text-[var(--avuny-text)]">{child.label}</div>
                        {child.description ? (
                          <div className="mt-0.5 text-xs text-[var(--avuny-muted)]">{child.description}</div>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {header.showLanguageSwitcher !== false ? (
            <Link
              href={switchedPath}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--avuny-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--avuny-text)] transition-colors hover:bg-[var(--avuny-surface)]"
              aria-label={locale === "en" ? "Switch to Arabic" : "Switch to English"}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === "en" ? "العربية" : "English"}</span>
            </Link>
          ) : null}

          {header.showThemeToggle !== false ? (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--avuny-border)] text-[var(--avuny-text)] transition-colors hover:bg-[var(--avuny-surface)]"
              aria-label="Toggle color theme"
            >
              {resolved === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : null}

          {header.loginCta?.label && header.loginCta?.href ? (
            <Link
              href={localizeHref(header.loginCta.href, locale)}
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--avuny-muted)] hover:text-[var(--avuny-text)] sm:inline-flex"
            >
              {header.loginCta.label}
            </Link>
          ) : null}

          {header.primaryCta?.label && header.primaryCta?.href ? (
            <Link
              href={localizeHref(header.primaryCta.href, locale)}
              className={`hidden sm:inline-flex ${getButtonVariantClass(
                header.primaryCta.variant ?? "primary",
                design.layout.buttonStyle,
              )}`}
            >
              {header.primaryCta.label}
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--avuny-border)] text-[var(--avuny-text)] lg:hidden"
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="border-t border-[var(--avuny-border)] bg-[var(--avuny-bg)] px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {(header.navItems ?? []).map((item) => (
              <Link
                key={item.href + item.label}
                href={localizeHref(item.href, locale)}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--avuny-text)] hover:bg-[var(--avuny-surface)]"
              >
                {item.label}
              </Link>
            ))}
            {header.primaryCta?.label && header.primaryCta?.href ? (
              <Link
                href={localizeHref(header.primaryCta.href, locale)}
                onClick={() => setMobileOpen(false)}
                className={`mt-2 w-full ${getButtonVariantClass(
                  header.primaryCta.variant ?? "primary",
                  design.layout.buttonStyle,
                )}`}
              >
                {header.primaryCta.label}
              </Link>
            ) : null}
          </nav>
        </div>
      ) : null}
    </header>
  )
}
