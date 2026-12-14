import type { DesignSettingsData, FaqItem, IndustryItem, IntegrationItem, Locale, ModuleItem, PageBlock, TestimonialItem } from "@/types/cms"

import { BenefitsBlock } from "./BenefitsBlock"
import { CTABlock } from "./CTABlock"
import { FAQBlock } from "./FAQBlock"
import { FeatureGridBlock } from "./FeatureGridBlock"
import { HeroBlock } from "./HeroBlock"
import { IndustryGridBlock } from "./IndustryGridBlock"
import { IntegrationsBlock } from "./IntegrationsBlock"
import { ModuleGridBlock } from "./ModuleGridBlock"
import { PricingBlock } from "./PricingBlock"
import { ProductShowcaseBlock } from "./ProductShowcaseBlock"
import { RichContentBlock } from "./RichContentBlock"
import { StatisticsBlock } from "./StatisticsBlock"
import { TestimonialsBlock } from "./TestimonialsBlock"
import { WorkflowStepsBlock } from "./WorkflowStepsBlock"

export interface RenderBlocksContext {
  locale: Locale
  design: DesignSettingsData
  modules?: ModuleItem[]
  industries?: IndustryItem[]
  integrations?: IntegrationItem[]
  testimonials?: TestimonialItem[]
  faqs?: FaqItem[]
}

export function RenderBlocks({
  blocks,
  ctx,
}: {
  blocks: PageBlock[]
  ctx: RenderBlocksContext
}) {
  const enabled = blocks.filter((b) => b.enabled !== false)

  return (
    <>
      {enabled.map((block, idx) => {
        const key = `${block.blockType}-${idx}`

        switch (block.blockType) {
          case "hero":
            return (
              <HeroBlock key={key} block={block} locale={ctx.locale} design={ctx.design} />
            )
          case "productShowcase":
            return (
              <ProductShowcaseBlock
                key={key}
                block={block}
                locale={ctx.locale}
                design={ctx.design}
              />
            )
          case "featureGrid":
            return <FeatureGridBlock key={key} block={block} design={ctx.design} />
          case "moduleGrid":
            return (
              <ModuleGridBlock
                key={key}
                block={block}
                locale={ctx.locale}
                design={ctx.design}
                modules={ctx.modules ?? []}
              />
            )
          case "industryGrid":
            return (
              <IndustryGridBlock
                key={key}
                block={block}
                locale={ctx.locale}
                design={ctx.design}
                industries={ctx.industries ?? []}
              />
            )
          case "benefits":
            return <BenefitsBlock key={key} block={block} design={ctx.design} />
          case "statistics":
            return <StatisticsBlock key={key} block={block} design={ctx.design} />
          case "workflowSteps":
            return <WorkflowStepsBlock key={key} block={block} design={ctx.design} />
          case "integrations":
            return (
              <IntegrationsBlock
                key={key}
                block={block}
                locale={ctx.locale}
                design={ctx.design}
                integrations={ctx.integrations ?? []}
              />
            )
          case "testimonials":
            return (
              <TestimonialsBlock
                key={key}
                block={block}
                design={ctx.design}
                testimonials={ctx.testimonials ?? []}
              />
            )
          case "pricing":
            return (
              <PricingBlock key={key} block={block} locale={ctx.locale} design={ctx.design} />
            )
          case "faq":
            return (
              <FAQBlock key={key} block={block} design={ctx.design} faqs={ctx.faqs ?? []} />
            )
          case "cta":
            return <CTABlock key={key} block={block} locale={ctx.locale} design={ctx.design} />
          case "richContent":
            return <RichContentBlock key={key} block={block} design={ctx.design} />
          default:
            // Unknown block type — skip gracefully (matches AGENTS.md LAC8)
            return null
        }
      })}
    </>
  )
}
