import type { Block } from "payload"

import { ctaField } from "../fields/ctaFields"
import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const ctaBlock: Block = {
  slug: "cta",
  labels: { singular: "Call to Action", plural: "Calls to Action" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "banner",
      options: [
        { label: "Elevated Banner", value: "banner" },
        { label: "Minimal Centered", value: "centered" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "headline", type: "text", required: true, localized: true },
    { name: "description", type: "textarea", localized: true },
    ctaField("primaryCta", "Primary CTA", true),
    ctaField("secondaryCta", "Secondary CTA", false),
    designOverrideFields(),
  ],
}
