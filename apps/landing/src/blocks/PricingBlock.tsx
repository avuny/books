import { Check } from "lucide-react"
import Link from "next/link"

import { getButtonVariantClass } from "@/lib/theme"
import type { DesignSettingsData, Locale, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type PricingData = Extract<PageBlock, { blockType: "pricing" }>

export function PricingBlock({
  block,
  locale,
  design,
}: {
  block: PricingData
  locale: Locale
  design: DesignSettingsData
}) {
  const tiers = block.tiers ?? []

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

          <div className={`grid gap-6 ${tiers.length <= 3 ? "md:grid-cols-3" : "md:grid-cols-2 lg:grid-cols-4"}`}>
            {tiers.map((tier) => (
              <div
                key={tier.name}
                className={`relative flex flex-col rounded-2xl p-6 text-start ${
                  tier.highlighted
                    ? "border-2 border-[var(--avuny-accent)] bg-[var(--avuny-bg)] shadow-xl shadow-slate-950/10 dark:shadow-black/40"
                    : style.cardClass
                }`}
              >
                {tier.highlighted ? (
                  <div className="absolute -top-3.5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2">
                    <span className="rounded-full bg-[var(--avuny-accent)] px-3 py-1 text-xs font-semibold text-white">
                      {tier.badge ?? (locale === "ar" ? "الأكثر شعبية" : "Most Popular")}
                    </span>
                  </div>
                ) : null}

                <div className="mb-6">
                  <h3 className="text-lg font-bold text-[var(--avuny-text)]">{tier.name}</h3>
                  <p className="mt-1 text-sm text-[var(--avuny-muted)]">{tier.tagline}</p>
                  <div className="mt-4">
                    <span className="text-3xl font-extrabold tracking-tight text-[var(--avuny-text)]">
                      {tier.priceLabel}
                    </span>
                    {tier.billingNote ? (
                      <span className="ms-1.5 text-sm text-[var(--avuny-muted)]">
                        {tier.billingNote}
                      </span>
                    ) : null}
                  </div>
                </div>

                <ul className="mb-8 flex-1 space-y-3">
                  {(tier.features ?? []).map((f) => (
                    <li key={f.text} className="flex items-start gap-2.5 text-sm text-[var(--avuny-muted)]">
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--avuny-accent)]"
                        aria-hidden="true"
                      />
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>

                {tier.cta?.label && tier.cta?.href ? (
                  <Link
                    href={tier.cta.href}
                    className={`w-full text-center ${getButtonVariantClass(
                      tier.highlighted ? "primary" : (tier.cta.variant ?? "outline"),
                      design.layout.buttonStyle,
                    )}`}
                  >
                    {tier.cta.label}
                  </Link>
                ) : null}
              </div>
            ))}
          </div>

          {block.footnote ? (
            <p className="mt-8 text-center text-xs text-[var(--avuny-muted)]">{block.footnote}</p>
          ) : null}
        </div>
      )}
    </SectionShell>
  )
}
