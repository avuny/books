import Link from "next/link"
import { notFound } from "next/navigation"

import { getModuleBySlug, getModules } from "@/lib/cms"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export async function generateStaticParams({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) return []
  const mods = await getModules(locale as Locale)
  return mods.map((m) => ({ slug: m.slug }))
}

export default async function ModulesListPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const modules = await getModules(l)

  return (
    <div className="mx-auto max-w-[var(--avuny-max-width)] px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="mb-10 text-4xl font-bold tracking-tight text-[var(--avuny-text)]">
        {l === "ar" ? "وحدات المنصة" : "Platform Modules"}
      </h1>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map((mod) => (
          <Link
            key={mod.key}
            href={`/${l}/modules/${mod.slug}`}
            className="rounded-2xl border border-[var(--avuny-border)] bg-[var(--avuny-bg)] p-6 text-start transition-all hover:-translate-y-0.5 hover:shadow-md"
          >
            <h2 className="text-lg font-semibold text-[var(--avuny-text)]">{mod.name}</h2>
            <p className="mt-2 text-sm text-[var(--avuny-muted)]">{mod.tagline}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
