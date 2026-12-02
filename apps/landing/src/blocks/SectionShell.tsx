import type { ReactNode } from "react"

import { Reveal } from "@/components/Motion"
import { resolveSectionStyle, type ResolvedSectionStyle } from "@/lib/theme"
import type { CmsDesignOverride, DesignSettingsData } from "@/types/cms"

export function SectionShell({
  id,
  designOverride,
  design,
  children,
}: {
  id?: string | null
  designOverride?: CmsDesignOverride | null
  design: DesignSettingsData
  children: (style: ResolvedSectionStyle) => ReactNode
}) {
  const style = resolveSectionStyle(designOverride, design)
  return (
    <section id={id || undefined} className={style.wrapperClass}>
      <div className={`${style.containerClass} ${style.alignClass}`}>
        <Reveal animation={style.animation}>{children(style)}</Reveal>
      </div>
    </section>
  )
}

export function SectionHeading({
  eyebrow,
  heading,
  subheading,
  centered = false,
}: {
  eyebrow?: string | null
  heading?: string | null
  subheading?: string | null
  centered?: boolean
}) {
  if (!eyebrow && !heading && !subheading) return null
  return (
    <div className={`mb-10 max-w-3xl ${centered ? "mx-auto text-center" : "text-start"}`}>
      {eyebrow ? (
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
          {eyebrow}
        </p>
      ) : null}
      {heading ? (
        <h2 className="text-3xl font-bold tracking-tight text-[var(--avuny-text)] sm:text-4xl">
          {heading}
        </h2>
      ) : null}
      {subheading ? (
        <p className="mt-3 text-base leading-relaxed text-[var(--avuny-muted)] sm:text-lg">
          {subheading}
        </p>
      ) : null}
    </div>
  )
}
