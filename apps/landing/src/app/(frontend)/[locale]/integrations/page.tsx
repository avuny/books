import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { CmsIcon } from "@/components/CmsIcon"
import { JsonLd } from "@/components/JsonLd"
import { getDefaultSeo, getIntegrations } from "@/lib/cms"
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const defaults = await getDefaultSeo(l)

  return buildPageMetadata({
    locale: l,
    defaults,
    titleOverride: l === "ar" ? "التكاملات" : "Integrations",
    slugPath: "integrations",
  })
}

export default async function IntegrationsPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const integrations = await getIntegrations(l)

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: l === "ar" ? "الرئيسية" : "Home", href: `/${l}` },
    { name: l === "ar" ? "التكاملات" : "Integrations", href: `/${l}/integrations` },
  ])

  return (
    <div className="mx-auto max-w-[var(--avuny-max-width)] px-4 py-16 sm:px-6 lg:px-8">
      <JsonLd data={breadcrumb} />
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
          {l === "ar" ? "التكاملات المعتمدة" : "Verified Integrations"}
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-[var(--avuny-text)]">
          {l === "ar" ? "التكاملات والبنية التحتية" : "Integrations & Ecosystem"}
        </h1>
        <p className="mt-4 text-base text-[var(--avuny-muted)]">
          {l === "ar"
            ? "تكاملات موثقة ومبنية مباشرة ضمن منصة أفوني."
            : "Verified integrations built directly into the Avuny platform."}
        </p>
      </div>

      {integrations.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-[var(--avuny-border)] bg-[var(--avuny-surface)] p-8 text-center">
          <p className="text-sm text-[var(--avuny-muted)]">
            {l === "ar"
              ? "سيتم عرض التكاملات المعتمدة هنا عند نشرها من نظام إدارة المحتوى."
              : "Verified integrations will appear here once published in the CMS."}
          </p>
        </div>
      ) : (
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {integrations.map((item) => (
            <div
              key={item.slug}
              className="rounded-2xl border border-[var(--avuny-border)] bg-[var(--avuny-bg)] p-6 text-start"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--avuny-surface)] text-[var(--avuny-primary)]">
                <CmsIcon name={item.icon ?? "plug"} className="h-5 w-5" />
              </div>
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--avuny-muted)]">
                {item.category}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-[var(--avuny-text)]">
                {item.name}
              </h2>
              <p className="mt-2 text-sm text-[var(--avuny-muted)]">{item.description}</p>
              {item.docsUrl ? (
                <a
                  href={item.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-block text-sm font-medium text-[var(--avuny-accent)] hover:underline"
                >
                  {l === "ar" ? "عرض التوثيق" : "View documentation"}
                </a>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
