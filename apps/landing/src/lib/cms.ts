import { draftMode } from "next/headers"

import {
  SEED_DEFAULT_SEO,
  SEED_FAQS,
  SEED_FOOTER,
  SEED_HEADER,
  SEED_HOMEPAGE_BLOCKS,
  SEED_INDUSTRIES,
  SEED_INDUSTRIES_AR,
  SEED_MODULES,
  SEED_MODULES_AR,
  SEED_SITE_SETTINGS,
} from "@/seed/data"
import type {
  ArticleItem,
  CmsPage,
  DefaultSeoData,
  DesignSettingsData,
  FaqItem,
  FooterConfigData,
  HeaderConfigData,
  IndustryItem,
  IntegrationItem,
  Locale,
  ModuleItem,
  PageBlock,
  SiteSettingsData,
  TestimonialItem,
} from "@/types/cms"

import { DEFAULT_DESIGN_SETTINGS } from "./theme"

// ---------------------------------------------------------------------------
// Seed fallback helpers (used when CMS DB is unreachable in dev/CI/build)
// ---------------------------------------------------------------------------

function fallbackSite(locale: Locale): SiteSettingsData {
  return SEED_SITE_SETTINGS[locale]
}

function fallbackHeader(locale: Locale): HeaderConfigData {
  return SEED_HEADER[locale] as HeaderConfigData
}

function fallbackFooter(locale: Locale): FooterConfigData {
  return SEED_FOOTER[locale]
}

function fallbackDefaultSeo(locale: Locale): DefaultSeoData {
  return SEED_DEFAULT_SEO[locale]
}

function fallbackModules(locale: Locale): ModuleItem[] {
  return SEED_MODULES.map((m, idx) => {
    const ar = locale === "ar" ? SEED_MODULES_AR[m.key] : undefined
    return { ...m, ...(ar ?? {}), id: `seed-mod-${idx}` }
  })
}

function fallbackIndustries(locale: Locale): IndustryItem[] {
  return SEED_INDUSTRIES.map((ind, idx) => {
    const ar = locale === "ar" ? SEED_INDUSTRIES_AR[ind.key] : undefined
    return { ...ind, ...(ar ?? {}), id: `seed-ind-${idx}` }
  })
}

function fallbackFaqs(locale: Locale): FaqItem[] {
  return SEED_FAQS.map((f, idx) => ({ id: `seed-faq-${idx}`, ...f[locale] }))
}

// ---------------------------------------------------------------------------
// Payload Local API & Draft Mode helpers (server-side only)
// ---------------------------------------------------------------------------

async function isDraftMode(): Promise<boolean> {
  try {
    const dm = await draftMode()
    return dm.isEnabled
  } catch {
    return false
  }
}

async function getPayload() {
  try {
    const { getPayload: gp } = await import("payload")
    const config = await import("@payload-config")
    return gp({ config: config.default })
  } catch {
    return null
  }
}

export async function getSiteSettings(locale: Locale): Promise<SiteSettingsData> {
  try {
    const payload = await getPayload()
    if (!payload) return fallbackSite(locale)
    const draft = await isDraftMode()
    const data = await payload.findGlobal({ slug: "site-settings", locale, draft })
    if (!data) return fallbackSite(locale)
    const rec = data as unknown as Record<string, unknown>
    const fb = fallbackSite(locale)
    return {
      siteName: (rec.siteName as string) ?? fb.siteName,
      tagline: (rec.tagline as string) ?? fb.tagline,
      contactEmail: (rec.contactEmail as string) ?? fb.contactEmail,
      appLoginUrl: (rec.appLoginUrl as string) ?? fb.appLoginUrl,
      appSignupUrl: (rec.appSignupUrl as string) ?? fb.appSignupUrl,
      copyrightText: (rec.copyrightText as string) ?? fb.copyrightText,
    }
  } catch {
    return fallbackSite(locale)
  }
}

export async function getDesignSettings(): Promise<DesignSettingsData> {
  try {
    const payload = await getPayload()
    if (!payload) return DEFAULT_DESIGN_SETTINGS
    const draft = await isDraftMode()
    const data = await payload.findGlobal({ slug: "design-settings", draft })
    if (!data) return DEFAULT_DESIGN_SETTINGS
    return data as unknown as DesignSettingsData
  } catch {
    return DEFAULT_DESIGN_SETTINGS
  }
}

export async function getHeaderConfig(locale: Locale): Promise<HeaderConfigData> {
  try {
    const payload = await getPayload()
    if (!payload) return fallbackHeader(locale)
    const draft = await isDraftMode()
    const data = await payload.findGlobal({ slug: "header-config", locale, draft })
    if (!data) return fallbackHeader(locale)
    return data as unknown as HeaderConfigData
  } catch {
    return fallbackHeader(locale)
  }
}

export async function getFooterConfig(locale: Locale): Promise<FooterConfigData> {
  try {
    const payload = await getPayload()
    if (!payload) return fallbackFooter(locale)
    const draft = await isDraftMode()
    const data = await payload.findGlobal({ slug: "footer-config", locale, draft })
    if (!data) return fallbackFooter(locale)
    return data as unknown as FooterConfigData
  } catch {
    return fallbackFooter(locale)
  }
}

export async function getDefaultSeo(locale: Locale): Promise<DefaultSeoData> {
  try {
    const payload = await getPayload()
    if (!payload) return fallbackDefaultSeo(locale)
    const draft = await isDraftMode()
    const data = await payload.findGlobal({ slug: "default-seo", locale, draft })
    if (!data) return fallbackDefaultSeo(locale)
    return data as unknown as DefaultSeoData
  } catch {
    return fallbackDefaultSeo(locale)
  }
}

export async function getHomepageBlocks(locale: Locale): Promise<PageBlock[]> {
  try {
    const payload = await getPayload()
    if (!payload) return SEED_HOMEPAGE_BLOCKS[locale]
    const draft = await isDraftMode()
    const data = await payload.findGlobal({ slug: "homepage-config", locale, draft })
    const blocks = (data as unknown as Record<string, unknown>)?.blocks as PageBlock[] | undefined
    return blocks && blocks.length > 0 ? blocks : SEED_HOMEPAGE_BLOCKS[locale]
  } catch {
    return SEED_HOMEPAGE_BLOCKS[locale]
  }
}

export async function getPageBySlug(slug: string, locale: Locale): Promise<CmsPage | null> {
  try {
    const payload = await getPayload()
    if (!payload) return null
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "pages",
      locale,
      draft,
      where: draft
        ? { slug: { equals: slug } }
        : { slug: { equals: slug }, _status: { equals: "published" } },
      limit: 1,
    })
    return (result.docs[0] as unknown as CmsPage) ?? null
  } catch {
    return null
  }
}

export async function getModules(locale: Locale): Promise<ModuleItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return fallbackModules(locale)
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "modules",
      locale,
      draft,
      where: draft ? undefined : { _status: { equals: "published" } },
      sort: "order",
      limit: 100,
    })
    const docs = result.docs as unknown as ModuleItem[]
    return docs.length > 0 ? docs : fallbackModules(locale)
  } catch {
    return fallbackModules(locale)
  }
}

export async function getIndustries(locale: Locale): Promise<IndustryItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return fallbackIndustries(locale)
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "industries",
      locale,
      draft,
      where: draft ? undefined : { _status: { equals: "published" } },
      sort: "order",
      limit: 100,
    })
    const docs = result.docs as unknown as IndustryItem[]
    return docs.length > 0 ? docs : fallbackIndustries(locale)
  } catch {
    return fallbackIndustries(locale)
  }
}

export async function getIntegrations(locale: Locale): Promise<IntegrationItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "integrations",
      locale,
      draft,
      where: draft
        ? { verified: { equals: true } }
        : { _status: { equals: "published" }, verified: { equals: true } },
      sort: "order",
      limit: 100,
    })
    return result.docs as unknown as IntegrationItem[]
  } catch {
    return []
  }
}

export async function getTestimonials(locale: Locale): Promise<TestimonialItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "testimonials",
      locale,
      draft,
      where: draft ? undefined : { _status: { equals: "published" } },
      limit: 20,
    })
    return result.docs as unknown as TestimonialItem[]
  } catch {
    return []
  }
}

export async function getFaqs(locale: Locale): Promise<FaqItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return fallbackFaqs(locale)
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "faqs",
      locale,
      draft,
      where: draft ? undefined : { _status: { equals: "published" } },
      sort: "order",
      limit: 50,
    })
    const docs = result.docs as unknown as FaqItem[]
    return docs.length > 0 ? docs : fallbackFaqs(locale)
  } catch {
    return fallbackFaqs(locale)
  }
}

export async function getArticles(locale: Locale, limit = 20): Promise<ArticleItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "articles",
      locale,
      draft,
      where: draft ? undefined : { _status: { equals: "published" } },
      sort: "-publishedAt",
      limit,
    })
    return result.docs as unknown as ArticleItem[]
  } catch {
    return []
  }
}

export async function getArticleBySlug(slug: string, locale: Locale): Promise<ArticleItem | null> {
  try {
    const payload = await getPayload()
    if (!payload) return null
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "articles",
      locale,
      draft,
      where: draft
        ? { slug: { equals: slug } }
        : { slug: { equals: slug }, _status: { equals: "published" } },
      limit: 1,
    })
    return (result.docs[0] as unknown as ArticleItem) ?? null
  } catch {
    return null
  }
}

export async function getModuleBySlug(slug: string, locale: Locale): Promise<ModuleItem | null> {
  try {
    const payload = await getPayload()
    if (!payload) {
      return fallbackModules(locale).find((m) => m.slug === slug) ?? null
    }
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "modules",
      locale,
      draft,
      where: draft
        ? { slug: { equals: slug } }
        : { slug: { equals: slug }, _status: { equals: "published" } },
      limit: 1,
    })
    return (
      (result.docs[0] as unknown as ModuleItem) ??
      fallbackModules(locale).find((m) => m.slug === slug) ??
      null
    )
  } catch {
    return fallbackModules(locale).find((m) => m.slug === slug) ?? null
  }
}

export async function getIndustryBySlug(slug: string, locale: Locale): Promise<IndustryItem | null> {
  try {
    const payload = await getPayload()
    if (!payload) {
      return fallbackIndustries(locale).find((i) => i.slug === slug) ?? null
    }
    const draft = await isDraftMode()
    const result = await payload.find({
      collection: "industries",
      locale,
      draft,
      where: draft
        ? { slug: { equals: slug } }
        : { slug: { equals: slug }, _status: { equals: "published" } },
      limit: 1,
    })
    return (
      (result.docs[0] as unknown as IndustryItem) ??
      fallbackIndustries(locale).find((i) => i.slug === slug) ??
      null
    )
  } catch {
    return fallbackIndustries(locale).find((i) => i.slug === slug) ?? null
  }
}
