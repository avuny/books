import { ArrowRight } from "lucide-react"
import Link from "next/link"

import { CmsIcon } from "@/components/CmsIcon"
import { getButtonVariantClass } from "@/lib/theme"
import type { DesignSettingsData, Locale, ModuleItem, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type ModuleGridData = Extract<PageBlock, { blockType: "moduleGrid" }>

const TIER_LABELS: Record<Locale, Record<ModuleItem["tier"], string>> = {
  en: {
    core: "Core Platform",
    business: "General Business Modules",
    industry: "Industry Modules",
  },
  ar: {
    core: "المنصة الأساسية",
    business: "وحدات الأعمال العامة",
    industry: "وحدات القطاعات",
  },
}

export function ModuleGridBlock({
  block,
  locale,
  design,
  modules,
}: {
  block: ModuleGridData
  locale: Locale
  design: DesignSettingsData
  modules: ModuleItem[]
}) {
  const tierFilter = block.tierFilter ?? "all"
  const filtered = modules.filter((m) => tierFilter === "all" || m.tier === tierFilter)
  const labels = TIER_LABELS[locale] ?? TIER_LABELS.en

  return (
    <SectionShell id={block.anchorId} designOverride={block.designOverride} design={design}>
      {(style) => (
        <div>
          <SectionHeading
            eyebrow={block.eyebrow}
            heading={block.heading}
            subheading={block.subheading}
          />

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((mod) => (
              <Link
                key={mod.key}
                href={`/${locale}/modules/${mod.slug}`}
                className={`group flex flex-col justify-between rounded-2xl p-6 text-start transition-all duration-200 hover:-translate-y-0.5 ${style.cardClass}`}
              >
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--avuny-border)] bg-[var(--avuny-surface)] text-[var(--avuny-accent)]">
                      <CmsIcon name={mod.icon} className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--avuny-muted)]">
                      {mod.badge || labels[mod.tier]}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold text-[var(--avuny-text)] group-hover:text-[var(--avuny-accent)]">
                    {mod.name}
                  </h3>
                  <p className="mt-1.5 text-sm font-medium text-[var(--avuny-muted)]">
                    {mod.tagline}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm text-[var(--avuny-muted)]">
                    {mod.description}
                  </p>
                </div>

                {mod.capabilities && mod.capabilities.length > 0 ? (
                  <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[var(--avuny-border)] pt-4">
                    {mod.capabilities.slice(0, 3).map((cap) => (
                      <span
                        key={cap.label}
                        className="rounded-md bg-[var(--avuny-surface)] px-2 py-0.5 text-xs text-[var(--avuny-muted)]"
                      >
                        {cap.label}
                      </span>
                    ))}
                  </div>
                ) : null}
              </Link>
            ))}
          </div>

          {block.cta?.label && block.cta?.href ? (
            <div className="mt-10 text-center">
              <Link
                href={`/${locale}${block.cta.href.startsWith("/") ? block.cta.href : `/${block.cta.href}`}`}
                className={getButtonVariantClass(
                  block.cta.variant ?? "outline",
                  design.layout.buttonStyle,
                )}
              >
                <span>{block.cta.label}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </SectionShell>
  )
}
