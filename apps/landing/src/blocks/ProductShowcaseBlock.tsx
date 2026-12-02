"use client"

import { CheckCircle2 } from "lucide-react"
import { useState } from "react"

import { ProductPreview } from "@/components/ProductPreview"
import type { DesignSettingsData, Locale, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type ShowcaseData = Extract<PageBlock, { blockType: "productShowcase" }>

export function ProductShowcaseBlock({
  block,
  locale,
  design,
}: {
  block: ShowcaseData
  locale: Locale
  design: DesignSettingsData
}) {
  const tabs = block.tabs ?? []
  const [activeKey, setActiveKey] = useState(tabs[0]?.key ?? "")
  const activeTab = tabs.find((t) => t.key === activeKey) ?? tabs[0]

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

          {tabs.length > 0 ? (
            <div className={`rounded-2xl p-6 sm:p-8 ${style.cardClass}`}>
              <div className="mb-8 flex flex-wrap justify-center gap-2" role="tablist">
                {tabs.map((tab) => {
                  const selected = tab.key === activeTab?.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveKey(tab.key)}
                      className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                        selected
                          ? "bg-[var(--avuny-accent)] text-white shadow-sm"
                          : "border border-[var(--avuny-border)] bg-[var(--avuny-surface)] text-[var(--avuny-muted)] hover:text-[var(--avuny-text)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>

              {activeTab ? (
                <div className="grid items-center gap-8 lg:grid-cols-12">
                  <div className="text-start lg:col-span-5">
                    <h3 className="text-2xl font-bold text-[var(--avuny-text)]">
                      {activeTab.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[var(--avuny-muted)] sm:text-base">
                      {activeTab.description}
                    </p>
                    {activeTab.highlights && activeTab.highlights.length > 0 ? (
                      <ul className="mt-6 space-y-3">
                        {activeTab.highlights.map((h) => (
                          <li key={h.text} className="flex items-start gap-2.5 text-sm text-[var(--avuny-text)]">
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--avuny-accent)]"
                              aria-hidden="true"
                            />
                            <span>{h.text}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <div className="lg:col-span-7">
                    <ProductPreview locale={locale} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <ProductPreview locale={locale} />
          )}
        </div>
      )}
    </SectionShell>
  )
}
