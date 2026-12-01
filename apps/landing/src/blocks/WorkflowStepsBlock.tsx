import type { DesignSettingsData, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type WorkflowData = Extract<PageBlock, { blockType: "workflowSteps" }>

export function WorkflowStepsBlock({
  block,
  design,
}: {
  block: WorkflowData
  design: DesignSettingsData
}) {
  const steps = block.steps ?? []
  const isVertical = block.variant === "vertical"

  return (
    <SectionShell id={block.anchorId} designOverride={block.designOverride} design={design}>
      {() => (
        <div>
          <SectionHeading
            eyebrow={block.eyebrow}
            heading={block.heading}
            subheading={block.subheading}
            centered
          />
          <div
            className={
              isVertical
                ? "mx-auto max-w-2xl space-y-8"
                : "relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4"
            }
          >
            {steps.map((step, idx) => (
              <div key={step.stepNumber} className="relative text-start">
                {!isVertical && idx < steps.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className="absolute start-full top-5 hidden w-full border-t border-dashed border-[var(--avuny-border)] lg:block"
                  />
                ) : null}
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[var(--avuny-accent)] bg-[var(--avuny-bg)] text-sm font-bold text-[var(--avuny-accent)]">
                  {step.stepNumber}
                </div>
                <h3 className="text-lg font-semibold text-[var(--avuny-text)]">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--avuny-muted)]">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </SectionShell>
  )
}
