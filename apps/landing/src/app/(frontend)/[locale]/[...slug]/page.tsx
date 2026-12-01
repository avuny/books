import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { RenderBlocks } from "@/blocks/RenderBlocks"
import {
  getDefaultSeo,
  getDesignSettings,
  getFaqs,
  getIndustries,
  getIntegrations,
  getModules,
  getPageBySlug,
  getTestimonials,
} from "@/lib/cms"
import { buildPageMetadata } from "@/lib/seo"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string[] }>
}): Promise<Metadata> {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const slugPath = slug.join("/")

  const [page, defaults] = await Promise.all([
    getPageBySlug(slugPath, l),
    getDefaultSeo(l),
  ])
  if (!page) return { title: "Not Found" }

  return buildPageMetadata({
    locale: l,
    seo: page.seo,
    defaults,
    titleOverride: page.seo?.title ?? page.title,
    slugPath,
  })
}

export default async function SlugPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string[] }>
}) {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const slugPath = slug.join("/")

  const [page, design, modules, industries, integrations, testimonials, faqs] =
    await Promise.all([
      getPageBySlug(slugPath, l),
      getDesignSettings(),
      getModules(l),
      getIndustries(l),
      getIntegrations(l),
      getTestimonials(l),
      getFaqs(l),
    ])

  if (!page) notFound()

  return (
    <RenderBlocks
      blocks={page.layout ?? []}
      ctx={{ locale: l, design, modules, industries, integrations, testimonials, faqs }}
    />
  )
}
