import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { RenderBlocks } from "@/blocks/RenderBlocks"
import { JsonLd } from "@/components/JsonLd"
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
import {
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  buildWebsiteJsonLd,
} from "@/lib/seo"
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

  const [blocks, design, modules, industries, integrations, testimonials, faqs, defaultSeo] =
    await Promise.all([
      getHomepageBlocks(l),
      getDesignSettings(),
      getModules(l),
      getIndustries(l),
      getIntegrations(l),
      getTestimonials(l),
      getFaqs(l),
      getDefaultSeo(l),
    ])

  const orgJsonLd = buildOrganizationJsonLd(defaultSeo)
  const websiteJsonLd = buildWebsiteJsonLd(defaultSeo)
  const softwareJsonLd = buildSoftwareApplicationJsonLd(defaultSeo)
  const faqJsonLd = buildFaqJsonLd(faqs)

  return (
    <>
      <JsonLd data={orgJsonLd} />
      <JsonLd data={websiteJsonLd} />
      <JsonLd data={softwareJsonLd} />
      <JsonLd data={faqJsonLd} />
      <RenderBlocks
        blocks={blocks}
        ctx={{ locale: l, design, modules, industries, integrations, testimonials, faqs }}
      />
    </>
  )
}
