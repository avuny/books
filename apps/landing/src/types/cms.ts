export const LOCALES = ["en", "ar"] as const
export type Locale = (typeof LOCALES)[number]

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value)
}

export interface CmsMedia {
  id?: string | number
  url?: string | null
  alt: string
  caption?: string | null
  width?: number | null
  height?: number | null
}

export interface CmsCta {
  label?: string | null
  href?: string | null
  variant?: "primary" | "secondary" | "outline" | "ghost" | null
  openInNewTab?: boolean | null
}

export interface CmsSeo {
  title?: string | null
  description?: string | null
  canonicalUrl?: string | null
  ogTitle?: string | null
  ogDescription?: string | null
  ogImage?: CmsMedia | string | number | null
  noIndex?: boolean | null
  noFollow?: boolean | null
  structuredDataType?: "none" | "SoftwareApplication" | "FAQPage" | "Article" | null
}

export interface CmsDesignOverride {
  colorScheme?: "inherit" | "light" | "dark" | "accent" | null
  backgroundVariant?: "default" | "surface" | "gradient" | "grid" | null
  containerWidth?: "default" | "narrow" | "wide" | "full" | null
  paddingY?: "default" | "compact" | "comfortable" | "spacious" | null
  textAlign?: "inherit" | "start" | "center" | null
  mediaPosition?: "start" | "end" | "bottom" | null
  cardStyle?: "inherit" | "elevated" | "bordered" | "soft" | null
  animation?: "inherit" | "none" | "fade" | "slideUp" | "stagger" | null
}

export interface ColorPalette {
  primary: string
  secondary: string
  accent: string
  background: string
  surface: string
  text: string
  muted: string
  border: string
}

export interface DesignSettingsData {
  defaultThemeMode: "system" | "light" | "dark"
  lightPalette: ColorPalette
  darkPalette: ColorPalette
  gradientPreset: "oceanic" | "cobalt" | "emerald" | "monochrome"
  typography: {
    headingFont: "jakarta" | "inter" | "system"
    bodyFont: "inter" | "jakarta" | "system"
    arabicFont: "ibm-plex" | "cairo"
    headingScale: "compact" | "balanced" | "editorial"
    lineHeight: "tight" | "normal" | "relaxed"
  }
  layout: {
    maxWidth: "1120px" | "1280px" | "1400px"
    sectionSpacing: "compact" | "comfortable" | "spacious"
    borderRadius: "sm" | "md" | "lg" | "xl"
    buttonStyle: "rounded" | "pill" | "sharp"
    cardStyle: "bordered" | "elevated" | "soft"
    animationPreset: "subtle" | "elevated" | "none"
  }
}

export interface SiteSettingsData {
  siteName: string
  tagline: string
  logo?: CmsMedia | null
  logoDark?: CmsMedia | null
  contactEmail?: string | null
  appLoginUrl?: string | null
  appSignupUrl?: string | null
  announcementBar?: {
    enabled?: boolean | null
    text?: string | null
    href?: string | null
  } | null
  socialLinks?: Array<{ platform: string; url: string }> | null
  copyrightText?: string | null
}

export interface HeaderConfigData {
  sticky?: boolean | null
  showLanguageSwitcher?: boolean | null
  showThemeToggle?: boolean | null
  navItems?: Array<{
    label: string
    href: string
    children?: Array<{ label: string; description?: string | null; href: string }> | null
  }> | null
  loginCta?: CmsCta | null
  primaryCta?: CmsCta | null
}

export interface FooterConfigData {
  summary?: string | null
  columns?: Array<{
    title: string
    links?: Array<{ label: string; href: string }> | null
  }> | null
  legalLinks?: Array<{ label: string; href: string }> | null
}

export interface DefaultSeoData {
  titleTemplate?: string | null
  defaultTitle: string
  defaultDescription: string
  defaultOgImage?: CmsMedia | null
  twitterHandle?: string | null
  organizationName?: string | null
  organizationDescription?: string | null
}

export interface ModuleItem {
  id: string
  key: string
  slug: string
  tier: "core" | "business" | "industry"
  order?: number | null
  name: string
  tagline: string
  description: string
  icon?: string | null
  badge?: string | null
  capabilities?: Array<{ label: string }> | null
  benefits?: Array<{ title: string; description: string }> | null
  dependsOn?: Array<{ moduleKey: string }> | null
  media?: CmsMedia | null
  seo?: CmsSeo | null
}

export interface IndustryItem {
  id: string
  key: string
  slug: string
  readiness: "available" | "planned"
  order?: number | null
  name: string
  tagline: string
  description: string
  icon?: string | null
  niches?: Array<{ label: string }> | null
  workflows?: Array<{ title: string; description: string }> | null
  recommendedModules?: Array<ModuleItem | string> | null
  media?: CmsMedia | null
  seo?: CmsSeo | null
}

export interface IntegrationItem {
  id: string
  name: string
  slug: string
  category: string
  description: string
  verified?: boolean | null
  icon?: string | null
  docsUrl?: string | null
  logo?: CmsMedia | null
  seo?: CmsSeo | null
}

export interface TestimonialItem {
  id: string
  quote: string
  authorName: string
  authorRole: string
  company: string
  avatar?: CmsMedia | null
  featured?: boolean | null
}

export interface FaqItem {
  id: string
  question: string
  answer: string
  category?: string | null
  order?: number | null
}

export interface ArticleItem {
  id: string
  title: string
  slug: string
  excerpt: string
  content: unknown
  category: string
  authorName?: string | null
  publishedAt: string
  coverImage?: CmsMedia | null
  seo?: CmsSeo | null
}

export interface SectionBase {
  id?: string | null
  enabled?: boolean | null
  anchorId?: string | null
  designOverride?: CmsDesignOverride | null
}

export type PageBlock =
  | (SectionBase & {
      blockType: "hero"
      variant?: "split" | "centered" | "minimal" | null
      eyebrow?: string | null
      headline: string
      subheadline: string
      badges?: Array<{ label: string }> | null
      primaryCta: CmsCta
      secondaryCta?: CmsCta | null
      showProductPreview?: boolean | null
      media?: CmsMedia | null
    })
  | (SectionBase & {
      blockType: "productShowcase"
      variant?: "tabs" | "spotlight" | null
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      tabs?: Array<{
        key: string
        label: string
        title: string
        description: string
        highlights?: Array<{ text: string }> | null
        media?: CmsMedia | null
      }> | null
    })
  | (SectionBase & {
      blockType: "featureGrid"
      variant?: "bento" | "cards" | "list" | null
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      items?: Array<{
        icon?: string | null
        title: string
        description: string
        badge?: string | null
      }> | null
    })
  | (SectionBase & {
      blockType: "moduleGrid"
      variant?: "grouped" | "grid" | null
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      tierFilter?: "all" | "core" | "business" | "industry" | null
      selectedModules?: Array<ModuleItem | string> | null
      cta?: CmsCta | null
    })
  | (SectionBase & {
      blockType: "industryGrid"
      variant?: "cards" | "directory" | null
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      selectedIndustries?: Array<IndustryItem | string> | null
      cta?: CmsCta | null
    })
  | (SectionBase & {
      blockType: "benefits"
      variant?: "split" | "pillars" | null
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      items?: Array<{
        icon?: string | null
        title: string
        description: string
        highlight?: string | null
      }> | null
    })
  | (SectionBase & {
      blockType: "statistics"
      eyebrow?: string | null
      heading?: string | null
      subheading?: string | null
      items?: Array<{
        value: string
        label: string
        note?: string | null
      }> | null
    })
  | (SectionBase & {
      blockType: "workflowSteps"
      variant?: "timeline" | "vertical" | null
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      steps?: Array<{
        stepNumber: string
        icon?: string | null
        title: string
        description: string
      }> | null
    })
  | (SectionBase & {
      blockType: "integrations"
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      selectedIntegrations?: Array<IntegrationItem | string> | null
      cta?: CmsCta | null
    })
  | (SectionBase & {
      blockType: "testimonials"
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      selectedTestimonials?: Array<TestimonialItem | string> | null
    })
  | (SectionBase & {
      blockType: "pricing"
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      showBillingToggle?: boolean | null
      monthlyLabel?: string | null
      annualLabel?: string | null
      tiers?: Array<{
        name: string
        badge?: string | null
        tagline: string
        priceLabel: string
        annualPriceLabel?: string | null
        billingNote?: string | null
        highlighted?: boolean | null
        features?: Array<{ text: string }> | null
        cta: CmsCta
      }> | null
      footnote?: string | null
    })
  | (SectionBase & {
      blockType: "faq"
      variant?: "accordion" | "grid" | null
      eyebrow?: string | null
      heading: string
      subheading?: string | null
      selectedFaqs?: Array<FaqItem | string> | null
    })
  | (SectionBase & {
      blockType: "cta"
      variant?: "banner" | "centered" | null
      eyebrow?: string | null
      headline: string
      description?: string | null
      primaryCta: CmsCta
      secondaryCta?: CmsCta | null
    })
  | (SectionBase & {
      blockType: "richContent"
      heading?: string | null
      content: unknown
    })

export interface CmsPage {
  id: string
  title: string
  slug: string
  layout?: PageBlock[] | null
  seo?: CmsSeo | null
}
