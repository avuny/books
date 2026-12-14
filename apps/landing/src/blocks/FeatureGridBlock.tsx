import { CmsIcon } from "@/components/CmsIcon"
import type { DesignSettingsData, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type FeatureGridData = Extract<PageBlock, { blockType: "featureGrid" }>

export function FeatureGridBlock({
  block,
  design,
}: {
  block: FeatureGridData
  design: DesignSettingsData
}) {
  const items = block.items ?? []
  const gridCols =
    block.variant === "list"
      ? "grid-cols-1 md:grid-cols-2"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"

  return (
    <SectionShell id={block.anchorId} designOverride={block.designOverride} design={design}>
      {(style) => (
        <div>
          <SectionHeading
            eyebrow={block.eyebrow}
            heading={block.heading}
            subheading={block.subheading}
          />
          <div className={`grid gap-6 ${gridCols}`}>
            {items.map((item) => (
              <div
                key={item.title}
                className={`rounded-2xl p-6 text-start transition-transform duration-200 hover:-translate-y-0.5 ${style.cardClass}`}
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--avuny-surface)] text-[var(--avuny-accent)] border border-[var(--avuny-border)]">
                    <CmsIcon name={item.icon} className="h-5 w-5" />
                  </div>
                  {item.badge ? (
                    <span className="rounded-full border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--avuny-muted)]">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <h3 className="text-lg font-semibold text-[var(--avuny-text)]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--avuny-muted)]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </SectionShell>
  )
}
