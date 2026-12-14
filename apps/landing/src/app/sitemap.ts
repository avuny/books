import { getIndustries, getModules } from "@/lib/cms"

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://avuny.com"

interface SitemapEntry {
  url: string
  lastModified?: string
  changeFrequency?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never"
  priority?: number
  alternates?: {
    languages?: Record<string, string>
  }
}

export default async function sitemap(): Promise<SitemapEntry[]> {
  const now = new Date().toISOString()

  const staticRoutes: SitemapEntry[] = [
    {
      url: `${SITE_URL}/en`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
      alternates: { languages: { en: `${SITE_URL}/en`, ar: `${SITE_URL}/ar` } },
    },
    {
      url: `${SITE_URL}/ar`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
      alternates: { languages: { en: `${SITE_URL}/en`, ar: `${SITE_URL}/ar` } },
    },
    {
      url: `${SITE_URL}/en/modules`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: { languages: { en: `${SITE_URL}/en/modules`, ar: `${SITE_URL}/ar/modules` } },
    },
    {
      url: `${SITE_URL}/ar/modules`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/en/industries`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: { languages: { en: `${SITE_URL}/en/industries`, ar: `${SITE_URL}/ar/industries` } },
    },
    {
      url: `${SITE_URL}/ar/industries`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/en/integrations`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/ar/integrations`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ]

  // Dynamic module pages
  const [enModules, arModules, enIndustries, arIndustries] = await Promise.all([
    getModules("en"),
    getModules("ar"),
    getIndustries("en"),
    getIndustries("ar"),
  ])

  const moduleRoutes: SitemapEntry[] = enModules.map((mod) => {
    const arMod = arModules.find((m) => m.key === mod.key)
    return {
      url: `${SITE_URL}/en/modules/${mod.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.75,
      alternates: arMod
        ? {
            languages: {
              en: `${SITE_URL}/en/modules/${mod.slug}`,
              ar: `${SITE_URL}/ar/modules/${arMod.slug}`,
            },
          }
        : undefined,
    }
  })

  const industryRoutes: SitemapEntry[] = enIndustries.map((ind) => {
    const arInd = arIndustries.find((i) => i.key === ind.key)
    return {
      url: `${SITE_URL}/en/industries/${ind.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.75,
      alternates: arInd
        ? {
            languages: {
              en: `${SITE_URL}/en/industries/${ind.slug}`,
              ar: `${SITE_URL}/ar/industries/${arInd.slug}`,
            },
          }
        : undefined,
    }
  })

  return [...staticRoutes, ...moduleRoutes, ...industryRoutes]
}
