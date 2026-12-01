import type { DesignSettingsData, PageBlock, TestimonialItem } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type TestimonialsData = Extract<PageBlock, { blockType: "testimonials" }>

export function TestimonialsBlock({
  block,
  design,
  testimonials,
}: {
  block: TestimonialsData
  design: DesignSettingsData
  testimonials: TestimonialItem[]
}) {
  // Hide the section entirely when there are no real testimonials
  if (testimonials.length === 0) return null

  return (
    <SectionShell id={block.anchorId} designOverride={block.designOverride} design={design}>
      {(style) => (
        <div>
          <SectionHeading
            eyebrow={block.eyebrow}
            heading={block.heading}
            subheading={block.subheading}
            centered
          />
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((t) => (
              <figure
                key={t.id}
                className={`flex flex-col justify-between rounded-2xl p-6 text-start ${style.cardClass}`}
              >
                <blockquote className="text-sm leading-relaxed text-[var(--avuny-muted)]">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption className="mt-5 flex items-center gap-3 border-t border-[var(--avuny-border)] pt-4">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--avuny-border)] bg-[var(--avuny-surface)] text-xs font-bold text-[var(--avuny-accent)]">
                    {t.authorName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--avuny-text)]">
                      {t.authorName}
                    </div>
                    <div className="text-xs text-[var(--avuny-muted)]">
                      {t.authorRole}, {t.company}
                    </div>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </SectionShell>
  )
}
