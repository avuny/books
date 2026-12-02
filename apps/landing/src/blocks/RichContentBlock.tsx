import { RichText } from "@/components/RichText"
import type { DesignSettingsData, PageBlock } from "@/types/cms"

import { SectionShell } from "./SectionShell"

type RichContentData = Extract<PageBlock, { blockType: "richContent" }>

export function RichContentBlock({
  block,
  design,
}: {
  block: RichContentData
  design: DesignSettingsData
}) {
  return (
    <SectionShell id={block.anchorId} designOverride={block.designOverride} design={design}>
      {() => (
        <div className="mx-auto max-w-3xl text-start">
          {block.heading ? (
            <h2 className="mb-6 text-3xl font-bold tracking-tight text-[var(--avuny-text)]">
              {block.heading}
            </h2>
          ) : null}
          <RichText content={block.content} />
        </div>
      )}
    </SectionShell>
  )
}
