import Link from "next/link"

import type { FooterConfigData, Locale, SiteSettingsData } from "@/types/cms"

function localizeHref(href: string, locale: Locale): string {
  if (!href.startsWith("/")) return href
  if (href === "/en" || href === "/ar" || href.startsWith("/en/") || href.startsWith("/ar/")) {
    return href
  }
  return `/${locale}${href === "/" ? "" : href}`
}

export function SiteFooter({
  locale,
  site,
  footer,
}: {
  locale: Locale
  site: SiteSettingsData
  footer: FooterConfigData
}) {
  return (
    <footer className="border-t border-[var(--avuny-border)] bg-[var(--avuny-surface)]">
      <div className="mx-auto max-w-[var(--avuny-max-width)] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4 text-start">
            <Link
              href={`/${locale}`}
              className="inline-flex items-center gap-2.5 text-lg font-bold text-[var(--avuny-text)]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--avuny-accent)] text-sm font-bold text-white">
                A
              </span>
              <span>{site.siteName}</span>
            </Link>
            {footer.summary || site.tagline ? (
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--avuny-muted)]">
                {footer.summary || site.tagline}
              </p>
            ) : null}
            {site.contactEmail ? (
              <p className="mt-4 text-sm text-[var(--avuny-muted)]">
                <a href={`mailto:${site.contactEmail}`} className="hover:text-[var(--avuny-text)]">
                  {site.contactEmail}
                </a>
              </p>
            ) : null}
          </div>

          <div className="grid gap-8 sm:grid-cols-3 lg:col-span-8">
            {(footer.columns ?? []).map((col) => (
              <div key={col.title} className="text-start">
                <h3 className="text-sm font-semibold text-[var(--avuny-text)]">{col.title}</h3>
                <ul className="mt-4 space-y-2.5">
                  {(col.links ?? []).map((link) => (
                    <li key={link.href + link.label}>
                      <Link
                        href={localizeHref(link.href, locale)}
                        className="text-sm text-[var(--avuny-muted)] transition-colors hover:text-[var(--avuny-text)]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[var(--avuny-border)] pt-8 text-xs text-[var(--avuny-muted)] sm:flex-row">
          <p>{site.copyrightText || `© ${new Date().getFullYear()} ${site.siteName}`}</p>
          <div className="flex flex-wrap items-center gap-5">
            {(footer.legalLinks ?? []).map((link) => (
              <Link
                key={link.href + link.label}
                href={localizeHref(link.href, locale)}
                className="hover:text-[var(--avuny-text)]"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
