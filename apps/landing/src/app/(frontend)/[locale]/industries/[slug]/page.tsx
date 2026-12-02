import { notFound } from "next/navigation"

import { getIndustryBySlug } from "@/lib/cms"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export default async function IndustryDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const ind = await getIndustryBySlug(slug, l)
  if (!ind) notFound()

  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
        {l === "ar" ? "قطاع" : "Industry"}
      </p>
      <h1 className="text-4xl font-bold tracking-tight text-[var(--avuny-text)]">{ind.name}</h1>
      <p className="mt-3 text-xl text-[var(--avuny-muted)]">{ind.tagline}</p>
      <p className="mt-6 text-base leading-relaxed text-[var(--avuny-muted)]">{ind.description}</p>

      {ind.niches && ind.niches.length > 0 ? (
        <div className="mt-10">
          <h2 className="mb-4 text-lg font-semibold text-[var(--avuny-text)]">
            {l === "ar" ? "يشمل" : "Covers"}
          </h2>
          <div className="flex flex-wrap gap-2">
            {ind.niches.map((n) => (
              <span
                key={n.label}
                className="rounded-full border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-3 py-1 text-xs font-medium text-[var(--avuny-muted)]"
              >
                {n.label}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
