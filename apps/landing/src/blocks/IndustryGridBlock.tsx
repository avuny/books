import { ArrowRight } from "lucide-react"
import Link from "next/link"

import { CmsIcon } from "@/components/CmsIcon"
import { getButtonVariantClass } from "@/lib/theme"
import type { DesignSettingsData, IndustryItem, Locale, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type IndustryGridData = Extract<PageBlock, { blockType: "industryGrid" }>

export function IndustryGridBlock({
  block,
  locale,
  design,
  industries,
}: {
  block: IndustryGridData
  locale: Locale
  design: DesignSettingsData
  industries: IndustryItem[]
}) {
  return (
    <SectionShell id={block.anchorId} designOverride={block.designOverride} design={design}>
      {(style) => (
        <div>
          <SectionHeading
            eyebrow={block.eyebrow}
            heading={block.heading}
            subheading={block.subheading}
          />

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {industries.map((ind) => (
              <Link
                key={ind.key}
                href={`/${locale}/industries/${ind.slug}`}
                className={`group flex flex-col justify-between rounded-2xl p-5 text-start transition-all duration-200 hover:-translate-y-0.5 ${style.cardClass}`}
              >
                <div>
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--avuny-border)] bg-[var(--avuny-surface)] text-[var(--avuny-accent)]">
                    <CmsIcon name={ind.icon} className="h-4 w-4" />
                  </div>
                  <h3 className="text-base font-semibold text-[var(--avuny-text)] group-hover:text-[var(--avuny-accent)]">
                    {ind.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[var(--avuny-muted)]">
                    {ind.tagline}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1 text-xs font-medium text-[var(--avuny-accent)]">
                  <span>{locale === "ar" ? "استكشف القطاع" : "Explore"}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </div>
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
                {block.cta.label}
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </SectionShell>
  )
}
