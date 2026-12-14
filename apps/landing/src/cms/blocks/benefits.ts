import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const benefitsBlock: Block = {
  slug: "benefits",
  labels: { singular: "Benefits", plural: "Benefits" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "split",
      options: [
        { label: "Split Overview + Cards", value: "split" },
        { label: "2-Column Pillars", value: "pillars" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "items",
      type: "array",
      fields: [
        { name: "icon", type: "text", defaultValue: "shield-check" },
        { name: "title", type: "text", required: true, localized: true },
        { name: "description", type: "textarea", required: true, localized: true },
        { name: "highlight", type: "text", localized: true },
      ],
    },
    designOverrideFields(),
  ],
}
