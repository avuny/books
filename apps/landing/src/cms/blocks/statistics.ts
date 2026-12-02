import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const statisticsBlock: Block = {
  slug: "statistics",
  labels: { singular: "Statistics", plural: "Statistics" },
  fields: [
    ...sectionMetaFields(),
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "items",
      type: "array",
      admin: {
        description: "Only enter verified, real platform metrics or architectural facts. Never fabricate customer counts.",
      },
      fields: [
        { name: "value", type: "text", required: true, localized: true },
        { name: "label", type: "text", required: true, localized: true },
        { name: "note", type: "text", localized: true },
      ],
    },
    designOverrideFields(),
  ],
}
