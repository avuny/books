import { ArrowRight } from "lucide-react"
import Link from "next/link"

import { Reveal } from "@/components/Motion"
import { ProductPreview } from "@/components/ProductPreview"
import { getButtonVariantClass, resolveSectionStyle } from "@/lib/theme"
import type { DesignSettingsData, Locale, PageBlock } from "@/types/cms"

type HeroData = Extract<PageBlock, { blockType: "hero" }>

function localizeHref(href: string, locale: Locale): string {
  if (!href.startsWith("/")) return href
  if (href === "/en" || href === "/ar" || href.startsWith("/en/") || href.startsWith("/ar/")) {
    return href
  }
  return `/${locale}${href === "/" ? "" : href}`
}

export function HeroBlock({
  block,
  locale,
  design,
}: {
  block: HeroData
  locale: Locale
  design: DesignSettingsData
}) {
  const style = resolveSectionStyle(block.designOverride, design)
  const isCentered = block.variant === "centered" || block.variant === "minimal"

  return (
    <section
      id={block.anchorId || undefined}
      className={`relative overflow-hidden border-b border-[var(--avuny-border)] avuny-hero-glow ${style.wrapperClass}`}
    >
      <div className={style.containerClass}>
        <div
          className={
            isCentered
              ? "mx-auto max-w-4xl text-center"
              : "grid items-center gap-12 lg:grid-cols-12"
          }
        >
          <Reveal
            animation={style.animation}
            className={isCentered ? "" : "text-start lg:col-span-6"}
          >
            {block.eyebrow ? (
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-3.5 py-1 text-xs font-semibold text-[var(--avuny-accent)]">
                {block.eyebrow}
              </p>
            ) : null}

            <h1 className="text-4xl font-bold tracking-tight text-[var(--avuny-text)] sm:text-5xl lg:text-6xl lg:leading-[1.08]">
              {block.headline}
            </h1>

            <p className="mt-5 text-base leading-relaxed text-[var(--avuny-muted)] sm:text-lg">
              {block.subheadline}
            </p>

            {block.badges && block.badges.length > 0 ? (
              <div
                className={`mt-5 flex flex-wrap gap-2 ${
                  isCentered ? "justify-center" : "justify-start"
                }`}
              >
                {block.badges.map((badge) => (
                  <span
                    key={badge.label}
                    className="rounded-lg border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-2.5 py-1 text-xs font-medium text-[var(--avuny-muted)]"
                  >
                    {badge.label}
                  </span>
                ))}
              </div>
            ) : null}

            <div
              className={`mt-8 flex flex-wrap items-center gap-3 ${
                isCentered ? "justify-center" : "justify-start"
              }`}
            >
              {block.primaryCta?.label && block.primaryCta?.href ? (
                <Link
                  href={localizeHref(block.primaryCta.href, locale)}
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
                  href={localizeHref(block.secondaryCta.href, locale)}
                  className={getButtonVariantClass(
                    block.secondaryCta.variant ?? "outline",
                    design.layout.buttonStyle,
                  )}
                >
                  {block.secondaryCta.label}
                </Link>
              ) : null}
            </div>
          </Reveal>

          {block.showProductPreview !== false && block.variant !== "minimal" ? (
            <Reveal
              animation={style.animation}
              delayMs={120}
              className={isCentered ? "mt-12" : "lg:col-span-6"}
            >
              <ProductPreview locale={locale} />
            </Reveal>
          ) : null}
        </div>
      </div>
    </section>
  )
}
