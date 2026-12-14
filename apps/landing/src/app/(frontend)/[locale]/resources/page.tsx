import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { JsonLd } from "@/components/JsonLd"
import { getArticles, getDefaultSeo } from "@/lib/cms"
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
    titleOverride: l === "ar" ? "الموارد والمقالات" : "Resources",
    slugPath: "resources",
  })
}

export default async function ResourcesPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const articles = await getArticles(l, 50)

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: l === "ar" ? "الرئيسية" : "Home", href: `/${l}` },
    { name: l === "ar" ? "الموارد" : "Resources", href: `/${l}/resources` },
  ])

  return (
    <div className="mx-auto max-w-[var(--avuny-max-width)] px-4 py-16 sm:px-6 lg:px-8">
      <JsonLd data={breadcrumb} />
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
          {l === "ar" ? "مركز المعرفة" : "Knowledge & Guides"}
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-[var(--avuny-text)]">
          {l === "ar" ? "الموارد والمقالات" : "Resources"}
        </h1>
        <p className="mt-4 text-base text-[var(--avuny-muted)]">
          {l === "ar"
            ? "أدلة عملية وتحديثات حول المنصة المعيارية وإدارة العمليات."
            : "Practical guides, architecture notes, and product updates."}
        </p>
      </div>

      {articles.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-[var(--avuny-border)] bg-[var(--avuny-surface)] p-8 text-center">
          <p className="text-sm text-[var(--avuny-muted)]">
            {l === "ar"
              ? "لا توجد مقالات منشورة حالياً."
              : "No articles published yet."}
          </p>
        </div>
      ) : (
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <Link
              key={article.slug}
              href={`/${l}/resources/${article.slug}`}
              className="flex flex-col justify-between rounded-2xl border border-[var(--avuny-border)] bg-[var(--avuny-bg)] p-6 text-start transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[var(--avuny-accent)]">
                  {article.category}
                </p>
                <h2 className="mt-2 text-lg font-semibold text-[var(--avuny-text)]">
                  {article.title}
                </h2>
                <p className="mt-2 text-sm text-[var(--avuny-muted)]">{article.excerpt}</p>
              </div>
              <p className="mt-6 text-xs text-[var(--avuny-muted)]">
                {new Date(article.publishedAt).toLocaleDateString(l === "ar" ? "ar-SA" : "en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
