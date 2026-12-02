import { CmsIcon } from "@/components/CmsIcon"
import type { DesignSettingsData, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type BenefitsData = Extract<PageBlock, { blockType: "benefits" }>

export function BenefitsBlock({
  block,
  design,
}: {
  block: BenefitsData
  design: DesignSettingsData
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
          <div className="grid gap-6 md:grid-cols-2">
            {(block.items ?? []).map((item) => (
              <div
                key={item.title}
                className={`flex items-start gap-4 rounded-2xl p-6 text-start ${style.cardClass}`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--avuny-border)] bg-[var(--avuny-surface)] text-[var(--avuny-accent)]">
                  <CmsIcon name={item.icon} className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-[var(--avuny-text)]">{item.title}</h3>
                    {item.highlight ? (
                      <span className="rounded-md bg-[var(--avuny-surface)] px-2 py-0.5 text-xs font-medium text-[var(--avuny-accent)]">
                        {item.highlight}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--avuny-muted)]">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </SectionShell>
  )
}
