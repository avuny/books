import type { DesignSettingsData, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type StatisticsData = Extract<PageBlock, { blockType: "statistics" }>

export function StatisticsBlock({
  block,
  design,
}: {
  block: StatisticsData
  design: DesignSettingsData
}) {
  const items = block.items ?? []
  if (items.length === 0) return null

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
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <div key={item.label} className={`rounded-2xl p-6 text-center ${style.cardClass}`}>
                <div className="text-3xl font-bold tracking-tight text-[var(--avuny-accent)] sm:text-4xl">
                  {item.value}
                </div>
                <div className="mt-2 text-sm font-semibold text-[var(--avuny-text)]">
                  {item.label}
                </div>
                {item.note ? (
                  <div className="mt-1 text-xs text-[var(--avuny-muted)]">{item.note}</div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </SectionShell>
  )
}
