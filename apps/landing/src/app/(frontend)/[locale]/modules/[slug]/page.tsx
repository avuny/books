import { notFound } from "next/navigation"

import { getModuleBySlug } from "@/lib/cms"
import { isLocale } from "@/lib/snapshot"
import type { Locale } from "@/types/cms"

export default async function ModuleDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const l = locale as Locale
  const mod = await getModuleBySlug(slug, l)
  if (!mod) notFound()

  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
        {mod.tier === "core"
          ? "Core Platform"
          : mod.tier === "industry"
            ? "Industry Module"
            : "Business Module"}
      </p>
      <h1 className="text-4xl font-bold tracking-tight text-[var(--avuny-text)]">{mod.name}</h1>
      <p className="mt-3 text-xl text-[var(--avuny-muted)]">{mod.tagline}</p>
      <p className="mt-6 text-base leading-relaxed text-[var(--avuny-muted)]">{mod.description}</p>

      {mod.capabilities && mod.capabilities.length > 0 ? (
        <div className="mt-10">
          <h2 className="mb-4 text-lg font-semibold text-[var(--avuny-text)]">
            {l === "ar" ? "الإمكانيات" : "Capabilities"}
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {mod.capabilities.map((cap) => (
              <li
                key={cap.label}
                className="flex items-center gap-2 text-sm text-[var(--avuny-muted)]"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--avuny-accent)]" />
                {cap.label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
