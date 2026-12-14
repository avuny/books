import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { JsonLd } from "@/components/JsonLd"
import { RichText } from "@/components/RichText"
import { getArticleBySlug, getDefaultSeo } from "@/lib/cms"
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}): Promise<Metadata> {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const [article, defaults] = await Promise.all([
    getArticleBySlug(slug, l),
    getDefaultSeo(l),
  ])
  if (!article) return { title: "Not Found" }

  return buildPageMetadata({
    locale: l,
    seo: article.seo,
    defaults,
    titleOverride: article.seo?.title ?? article.title,
    slugPath: `resources/${slug}`,
  })
}

export default async function ResourceDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const article = await getArticleBySlug(slug, l)
  if (!article) notFound()

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: l === "ar" ? "الرئيسية" : "Home", href: `/${l}` },
    { name: l === "ar" ? "الموارد" : "Resources", href: `/${l}/resources` },
    { name: article.title, href: `/${l}/resources/${slug}` },
  ])

  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <JsonLd data={breadcrumb} />
      <Link
        href={`/${l}/resources`}
        className="text-sm font-medium text-[var(--avuny-accent)] hover:underline"
      >
        {l === "ar" ? "← العودة إلى الموارد" : "← Back to Resources"}
      </Link>
      <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
        {article.category}
      </p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-[var(--avuny-text)]">
        {article.title}
      </h1>
      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-[var(--avuny-muted)]">
        {article.authorName ? <span>{article.authorName}</span> : null}
        <time dateTime={article.publishedAt}>
          {new Date(article.publishedAt).toLocaleDateString(l === "ar" ? "ar-SA" : "en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </time>
      </div>
      <div className="mt-10 border-t border-[var(--avuny-border)] pt-8">
        <RichText content={article.content} />
      </div>
    </article>
  )
}
