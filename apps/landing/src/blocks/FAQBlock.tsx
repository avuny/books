"use client"

import { ChevronDown } from "lucide-react"
import { useState } from "react"

import type { DesignSettingsData, FaqItem, PageBlock } from "@/types/cms"

import { SectionHeading, SectionShell } from "./SectionShell"

type FaqData = Extract<PageBlock, { blockType: "faq" }>

function AccordionItem({ faq, style }: { faq: FaqItem; style: { cardClass: string } }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`rounded-xl ${style.cardClass}`}>
      <button
        type="button"
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="text-sm font-semibold text-[var(--avuny-text)]">{faq.question}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--avuny-muted)] transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <div className="border-t border-[var(--avuny-border)] px-5 pb-4 pt-3">
          <p className="text-sm leading-relaxed text-[var(--avuny-muted)]">{faq.answer}</p>
        </div>
      ) : null}
    </div>
  )
}

export function FAQBlock({
  block,
  design,
  faqs,
}: {
  block: FaqData
  design: DesignSettingsData
  faqs: FaqItem[]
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
          <div className="mx-auto max-w-3xl space-y-3">
            {faqs.map((faq) => (
              <AccordionItem key={faq.id} faq={faq} style={style} />
            ))}
          </div>
        </div>
      )}
    </SectionShell>
  )
}
