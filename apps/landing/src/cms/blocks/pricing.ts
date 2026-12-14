import type { Block } from "payload"

import { ctaField } from "../fields/ctaFields"
import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const pricingBlock: Block = {
  slug: "pricing",
  labels: { singular: "Pricing", plural: "Pricing Sections" },
  fields: [
    ...sectionMetaFields(),
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "showBillingToggle",
      type: "checkbox",
      defaultValue: false,
    },
    { name: "monthlyLabel", type: "text", localized: true },
    { name: "annualLabel", type: "text", localized: true },
    {
      name: "tiers",
      type: "array",
      admin: {
        description: "Configure packaging tiers in CMS. Leave priceLabel as 'Custom' or 'Contact Sales' if commercial pricing is not yet published.",
      },
      fields: [
        { name: "name", type: "text", required: true, localized: true },
        { name: "badge", type: "text", localized: true },
        { name: "tagline", type: "text", required: true, localized: true },
        { name: "priceLabel", type: "text", required: true, localized: true },
        { name: "annualPriceLabel", type: "text", localized: true },
        { name: "billingNote", type: "text", localized: true },
        { name: "highlighted", type: "checkbox", defaultValue: false },
        {
          name: "features",
          type: "array",
          fields: [{ name: "text", type: "text", required: true, localized: true }],
        },
        ctaField("cta", "Tier CTA", true),
      ],
    },
    { name: "footnote", type: "text", localized: true },
    designOverrideFields(),
  ],
}
