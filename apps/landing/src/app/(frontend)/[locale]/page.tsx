import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { RenderBlocks } from "@/blocks/RenderBlocks"
import {
  getDefaultSeo,
  getDesignSettings,
  getFaqs,
  getHomepageBlocks,
  getIndustries,
  getIntegrations,
  getModules,
  getSiteSettings,
  getTestimonials,
} from "@/lib/cms"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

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
    title: seo.defaultTitle,
    description: seo.defaultDescription,
    openGraph: {
      title: seo.defaultTitle,
      description: seo.defaultDescription,
      siteName: site.siteName,
      type: "website",
      locale: locale === "ar" ? "ar_SA" : "en_US",
    },
    alternates: {
      languages: { en: "/en", ar: "/ar" },
    },
  }
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale

  const [blocks, design, modules, industries, integrations, testimonials, faqs] =
    await Promise.all([
      getHomepageBlocks(l),
      getDesignSettings(),
      getModules(l),
      getIndustries(l),
      getIntegrations(l),
      getTestimonials(l),
      getFaqs(l),
    ])

  return (
    <RenderBlocks
      blocks={blocks}
      ctx={{ locale: l, design, modules, industries, integrations, testimonials, faqs }}
    />
  )
}
