import { ArrowRight } from "lucide-react"
import Link from "next/link"

import { getButtonVariantClass } from "@/lib/theme"
import type { DesignSettingsData, Locale, PageBlock } from "@/types/cms"

import { SectionShell } from "./SectionShell"

type CtaData = Extract<PageBlock, { blockType: "cta" }>

export function CTABlock({
  block,
  locale,
  design,
}: {
  block: CtaData
  locale: Locale
  design: DesignSettingsData
}) {
  return (
    <SectionShell id={block.anchorId} designOverride={block.designOverride} design={design}>
      {(style) => (
        <div
          className={`relative overflow-hidden rounded-3xl p-8 text-center sm:p-12 ${style.cardClass}`}
        >
          {block.eyebrow ? (
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
              {block.eyebrow}
            </p>
          ) : null}

          <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight text-[var(--avuny-text)] sm:text-4xl">
            {block.headline}
          </h2>

          {block.description ? (
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[var(--avuny-muted)]">
              {block.description}
            </p>
          ) : null}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {block.primaryCta?.label && block.primaryCta?.href ? (
              <Link
                href={`/${locale}${block.primaryCta.href.startsWith("/") ? block.primaryCta.href : `/${block.primaryCta.href}`}`}
                className={getButtonVariantClass(
                  block.primaryCta.variant ?? "primary",
                  design.layout.buttonStyle,
                )}
              >
                <span>{block.primaryCta.label}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            ) : null}

            {block.secondaryCta?.label && block.secondaryCta?.href ? (
              <Link
                href={`/${locale}${block.secondaryCta.href.startsWith("/") ? block.secondaryCta.href : `/${block.secondaryCta.href}`}`}
                className={getButtonVariantClass(
                  block.secondaryCta.variant ?? "outline",
                  design.layout.buttonStyle,
                )}
              >
                {block.secondaryCta.label}
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </SectionShell>
  )
}
