import Link from "next/link"
import { notFound } from "next/navigation"

import { getIndustries } from "@/lib/cms"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export default async function IndustriesPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const industries = await getIndustries(l)

  return (
    <div className="mx-auto max-w-[var(--avuny-max-width)] px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="mb-10 text-4xl font-bold tracking-tight text-[var(--avuny-text)]">
        {l === "ar" ? "القطاعات الصناعية" : "Industry Solutions"}
      </h1>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
        {industries.map((ind) => (
          <Link
            key={ind.key}
            href={`/${l}/industries/${ind.slug}`}
            className="rounded-2xl border border-[var(--avuny-border)] bg-[var(--avuny-bg)] p-5 text-start transition-all hover:-translate-y-0.5"
          >
            <h2 className="text-base font-semibold text-[var(--avuny-text)]">{ind.name}</h2>
            <p className="mt-1.5 text-xs text-[var(--avuny-muted)] line-clamp-3">{ind.tagline}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
