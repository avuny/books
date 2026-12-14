import { ArrowRight } from "lucide-react"
import Link from "next/link"

import { CmsIcon } from "@/components/CmsIcon"
import { getButtonVariantClass } from "@/lib/theme"
import type { DesignSettingsData, IntegrationItem, Locale, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type IntegrationsData = Extract<PageBlock, { blockType: "integrations" }>

export function IntegrationsBlock({
  block,
  locale,
  design,
  integrations,
}: {
  block: IntegrationsData
  locale: Locale
  design: DesignSettingsData
  integrations: IntegrationItem[]
}) {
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

          {integrations.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {integrations.map((int) => (
                <div
                  key={int.id}
                  className={`flex flex-col items-center gap-2 rounded-2xl p-4 text-center ${style.cardClass}`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--avuny-border)] bg-[var(--avuny-surface)] text-[var(--avuny-text)]">
                    <CmsIcon name={int.icon} className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-medium text-[var(--avuny-text)]">{int.name}</span>
                  <span className="text-xs text-[var(--avuny-muted)]">{int.category}</span>
                </div>
              ))}
            </div>
          ) : null}

          {block.cta?.label && block.cta?.href ? (
            <div className="mt-10 text-center">
              <Link
                href={`/${locale}${block.cta.href.startsWith("/") ? block.cta.href : `/${block.cta.href}`}`}
                className={getButtonVariantClass(
                  block.cta.variant ?? "outline",
                  design.layout.buttonStyle,
                )}
              >
                <span>{block.cta.label}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </SectionShell>
  )
}
