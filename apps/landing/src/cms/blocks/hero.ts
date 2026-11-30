import type { Block } from "payload"

import { ctaField } from "../fields/ctaFields"
import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const heroBlock: Block = {
  slug: "hero",
  labels: { singular: "Hero", plural: "Heroes" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "split",
      options: [
        { label: "Split (Text + Dashboard Preview)", value: "split" },
        { label: "Centered with Interactive Preview", value: "centered" },
        { label: "Minimal Editorial", value: "minimal" },
      ],
    },
    {
      name: "eyebrow",
      type: "text",
      localized: true,
    },
    {
      name: "headline",
      type: "text",
      required: true,
      localized: true,
    },
    {
      name: "subheadline",
      type: "textarea",
      required: true,
      localized: true,
    },
    {
      name: "badges",
      type: "array",
      fields: [{ name: "label", type: "text", localized: true, required: true }],
    },
    ctaField("primaryCta", "Primary CTA", true),
    ctaField("secondaryCta", "Secondary CTA", false),
    {
      name: "showProductPreview",
      type: "checkbox",
      defaultValue: true,
      admin: { description: "Render the interactive Avuny platform preview." },
    },
    {
      name: "media",
      type: "upload",
      relationTo: "media",
    },
    designOverrideFields(),
  ],
}
