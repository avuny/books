import type { Metadata } from "next"
import { notFound } from "next/navigation"
import type { ReactNode } from "react"

import { SiteFooter } from "@/components/SiteFooter"
import { SiteHeader } from "@/components/SiteHeader"
import { ThemeProvider } from "@/components/ThemeProvider"
import {
  getDefaultSeo,
  getDesignSettings,
  getFooterConfig,
  getHeaderConfig,
  getSiteSettings,
} from "@/lib/cms"
import { buildDesignCss } from "@/lib/theme"
import { isLocale, LOCALES } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

import "../../globals.css"

export const dynamicParams = false

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const [seo, site] = await Promise.all([
    getDefaultSeo(locale as Locale),
    getSiteSettings(locale as Locale),
  ])
  return {
    title: { template: seo.titleTemplate ?? "%s | Avuny", default: seo.defaultTitle },
    description: seo.defaultDescription,
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL ?? "https://avuny.com",
    ),
    openGraph: {
      siteName: site.siteName,
      type: "website",
    },
  }
}

export default async function FrontendLocaleLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale

  const [site, header, footer, design] = await Promise.all([
    getSiteSettings(l),
    getHeaderConfig(l),
    getFooterConfig(l),
    getDesignSettings(),
  ])

  const designCss = buildDesignCss(design)

  return (
    <html lang={l} dir={l === "ar" ? "rtl" : "ltr"}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: designCss }} />
      </head>
      <body suppressHydrationWarning>
        <ThemeProvider defaultMode={design.defaultThemeMode}>
          <SiteHeader locale={l} site={site} header={header} design={design} />
          <main>{children}</main>
          <SiteFooter locale={l} site={site} footer={footer} />
        </ThemeProvider>
      </body>
    </html>
  )
}
