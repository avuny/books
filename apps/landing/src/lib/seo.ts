import type { Metadata } from "next"
import type { CmsSeo, DefaultSeoData, Locale } from "@/types/cms"

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://avuny.com"

export function buildPageMetadata({
  locale,
  seo,
  defaults,
  titleOverride,
  slugPath,
}: {
  locale: Locale
  seo?: CmsSeo | null
  defaults: DefaultSeoData
  titleOverride?: string
  slugPath?: string
}): Metadata {
  const rawTitle = titleOverride ?? seo?.title ?? defaults.defaultTitle
  const description = seo?.description ?? defaults.defaultDescription
  const canonicalUrl =
    seo?.canonicalUrl ?? `${SITE_URL}/${locale}${slugPath ? `/${slugPath}` : ""}`
  const ogTitle = seo?.ogTitle ?? rawTitle
  const ogDescription = seo?.ogDescription ?? description
  const noIndex = seo?.noIndex ?? false
  const noFollow = seo?.noFollow ?? false

  return {
    title: rawTitle,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: {
        en: `${SITE_URL}/en${slugPath ? `/${slugPath}` : ""}`,
        ar: `${SITE_URL}/ar${slugPath ? `/${slugPath}` : ""}`,
      },
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonicalUrl,
      type: "website",
      locale: locale === "ar" ? "ar_SA" : "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      site: defaults.twitterHandle ?? undefined,
    },
    robots: {
      index: !noIndex,
      follow: !noFollow,
      googleBot: { index: !noIndex, follow: !noFollow },
    },
  }
}

export function buildOrganizationJsonLd(seo: DefaultSeoData) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: seo.organizationName ?? "Avuny",
    description: seo.organizationDescription ?? seo.defaultDescription,
    url: SITE_URL,
  }
}

export function buildWebsiteJsonLd(seo: DefaultSeoData) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: seo.organizationName ?? "Avuny",
    url: SITE_URL,
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_URL}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  }
}

export function buildSoftwareApplicationJsonLd(seo: DefaultSeoData) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: seo.organizationName ?? "Avuny",
    description: seo.defaultDescription,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  }
}

export function buildFaqJsonLd(faqs: Array<{ question: string; answer: string }>) {
  if (faqs.length === 0) return null
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  }
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; href: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.href.startsWith("http") ? item.href : `${SITE_URL}${item.href}`,
    })),
  }
}
