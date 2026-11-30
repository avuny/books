import type {
  ArticleItem,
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
// Fallback data used when CMS is not reachable (dev, CI, build without DB)
// ---------------------------------------------------------------------------

const FALLBACK_SITE: SiteSettingsData = {
  siteName: "Avuny",
  tagline: "One platform. Every industry.",
  contactEmail: "hello@avuny.com",
  appLoginUrl: "/en",
  appSignupUrl: "/en",
  copyrightText: `© ${new Date().getFullYear()} Avuny. All rights reserved.`,
}

const FALLBACK_HEADER: HeaderConfigData = {
  sticky: true,
  showLanguageSwitcher: true,
  showThemeToggle: true,
  navItems: [
    { label: "Platform", href: "/", children: [] },
    { label: "Modules", href: "/modules" },
    { label: "Industries", href: "/industries" },
    { label: "Integrations", href: "/integrations" },
    { label: "Resources", href: "/resources" },
  ],
  loginCta: { label: "Sign in", href: "/en", variant: "ghost" },
  primaryCta: { label: "Start free", href: "/en", variant: "primary" },
}

const FALLBACK_FOOTER: FooterConfigData = {
  summary: "Avuny is a modular, multi-industry business platform built for real operations.",
  columns: [
    {
      title: "Platform",
      links: [
        { label: "Modules", href: "/modules" },
        { label: "Industries", href: "/industries" },
        { label: "Integrations", href: "/integrations" },
        { label: "Pricing", href: "/#pricing" },
      ],
    },
    {
      title: "Resources",
      links: [
        { label: "Documentation", href: "/resources" },
        { label: "Blog", href: "/resources" },
      ],
    },
    {
      title: "Company",
      links: [
        { label: "About", href: "/#about" },
        { label: "Contact", href: "/#contact" },
      ],
    },
  ],
  legalLinks: [
    { label: "Privacy Policy", href: "/privacy" },
    { label: "Terms of Service", href: "/terms" },
  ],
}

const FALLBACK_DEFAULT_SEO: DefaultSeoData = {
  titleTemplate: "%s | Avuny",
  defaultTitle: "Avuny — One platform. Every industry.",
  defaultDescription:
    "Avuny is a modular, multi-industry business management platform. Manage inventory, sales, purchasing, accounting, CRM, HR, and industry-specific workflows in one unified system.",
  organizationName: "Avuny",
}

// ---------------------------------------------------------------------------
// Payload Local API helpers (server-side only)
// ---------------------------------------------------------------------------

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
    if (!payload) return FALLBACK_SITE
    const data = await payload.findGlobal({ slug: "site-settings", locale })
    if (!data) return FALLBACK_SITE
    return {
      siteName: (data as Record<string, unknown>).siteName as string ?? FALLBACK_SITE.siteName,
      tagline: (data as Record<string, unknown>).tagline as string ?? FALLBACK_SITE.tagline,
      contactEmail: (data as Record<string, unknown>).contactEmail as string ?? undefined,
      appLoginUrl: (data as Record<string, unknown>).appLoginUrl as string ?? "/en",
      appSignupUrl: (data as Record<string, unknown>).appSignupUrl as string ?? "/en",
      copyrightText: (data as Record<string, unknown>).copyrightText as string ?? FALLBACK_SITE.copyrightText,
    }
  } catch {
    return FALLBACK_SITE
  }
}

export async function getDesignSettings(): Promise<DesignSettingsData> {
  try {
    const payload = await getPayload()
    if (!payload) return DEFAULT_DESIGN_SETTINGS
    const data = await payload.findGlobal({ slug: "design-settings" })
    if (!data) return DEFAULT_DESIGN_SETTINGS
    return data as unknown as DesignSettingsData
  } catch {
    return DEFAULT_DESIGN_SETTINGS
  }
}

export async function getHeaderConfig(locale: Locale): Promise<HeaderConfigData> {
  try {
    const payload = await getPayload()
    if (!payload) return FALLBACK_HEADER
    const data = await payload.findGlobal({ slug: "header-config", locale })
    if (!data) return FALLBACK_HEADER
    return data as unknown as HeaderConfigData
  } catch {
    return FALLBACK_HEADER
  }
}

export async function getFooterConfig(locale: Locale): Promise<FooterConfigData> {
  try {
    const payload = await getPayload()
    if (!payload) return FALLBACK_FOOTER
    const data = await payload.findGlobal({ slug: "footer-config", locale })
    if (!data) return FALLBACK_FOOTER
    return data as unknown as FooterConfigData
  } catch {
    return FALLBACK_FOOTER
  }
}

export async function getDefaultSeo(locale: Locale): Promise<DefaultSeoData> {
  try {
    const payload = await getPayload()
    if (!payload) return FALLBACK_DEFAULT_SEO
    const data = await payload.findGlobal({ slug: "default-seo", locale })
    if (!data) return FALLBACK_DEFAULT_SEO
    return data as unknown as DefaultSeoData
  } catch {
    return FALLBACK_DEFAULT_SEO
  }
}

export async function getHomepageBlocks(locale: Locale): Promise<PageBlock[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const data = await payload.findGlobal({ slug: "homepage-config", locale })
    return ((data as Record<string, unknown>)?.blocks as PageBlock[] | undefined) ?? []
  } catch {
    return []
  }
}

export async function getModules(locale: Locale): Promise<ModuleItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const result = await payload.find({
      collection: "modules",
      locale,
      where: { _status: { equals: "published" } },
      sort: "order",
      limit: 100,
    })
    return result.docs as unknown as ModuleItem[]
  } catch {
    return []
  }
}

export async function getIndustries(locale: Locale): Promise<IndustryItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const result = await payload.find({
      collection: "industries",
      locale,
      where: { _status: { equals: "published" } },
      sort: "order",
      limit: 100,
    })
    return result.docs as unknown as IndustryItem[]
  } catch {
    return []
  }
}

export async function getIntegrations(locale: Locale): Promise<IntegrationItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const result = await payload.find({
      collection: "integrations",
      locale,
      where: { _status: { equals: "published" }, verified: { equals: true } },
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
    const result = await payload.find({
      collection: "testimonials",
      locale,
      where: { _status: { equals: "published" } },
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
    if (!payload) return []
    const result = await payload.find({
      collection: "faqs",
      locale,
      where: { _status: { equals: "published" } },
      sort: "order",
      limit: 50,
    })
    return result.docs as unknown as FaqItem[]
  } catch {
    return []
  }
}

export async function getArticles(locale: Locale, limit = 20): Promise<ArticleItem[]> {
  try {
    const payload = await getPayload()
    if (!payload) return []
    const result = await payload.find({
      collection: "articles",
      locale,
      where: { _status: { equals: "published" } },
      sort: "-publishedAt",
      limit,
    })
    return result.docs as unknown as ArticleItem[]
  } catch {
    return []
  }
}

export async function getModuleBySlug(slug: string, locale: Locale): Promise<ModuleItem | null> {
  try {
    const payload = await getPayload()
    if (!payload) return null
    const result = await payload.find({
      collection: "modules",
      locale,
      where: { slug: { equals: slug }, _status: { equals: "published" } },
      limit: 1,
    })
    return (result.docs[0] as unknown as ModuleItem) ?? null
  } catch {
    return null
  }
}

export async function getIndustryBySlug(slug: string, locale: Locale): Promise<IndustryItem | null> {
  try {
    const payload = await getPayload()
    if (!payload) return null
    const result = await payload.find({
      collection: "industries",
      locale,
      where: { slug: { equals: slug }, _status: { equals: "published" } },
      limit: 1,
    })
    return (result.docs[0] as unknown as IndustryItem) ?? null
  } catch {
    return null
  }
}
