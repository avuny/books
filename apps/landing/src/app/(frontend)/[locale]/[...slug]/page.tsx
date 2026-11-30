import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { RenderBlocks } from "@/blocks/RenderBlocks"
import { getDesignSettings, getFaqs, getIndustries, getIntegrations, getModules, getTestimonials } from "@/lib/cms"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string[] }>
}): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return {
    title: "Page",
    robots: { index: true, follow: true },
  }
}

export default async function SlugPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string[] }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale

  // Try to load a CMS page by slug — this is a placeholder until the Pages collection
  // has a build-time slug list. For now, 404 unknown slugs.
  const [design, modules, industries, integrations, testimonials, faqs] = await Promise.all([
    getDesignSettings(),
    getModules(l),
    getIndustries(l),
    getIntegrations(l),
    getTestimonials(l),
    getFaqs(l),
  ])

  // CMS pages with dynamic blocks can be rendered here via getPageBySlug().
  // For now we render an empty page so the route exists and typecheck passes.
  return (
    <RenderBlocks
      blocks={[]}
      ctx={{ locale: l, design, modules, industries, integrations, testimonials, faqs }}
    />
  )
}
