import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const productShowcaseBlock: Block = {
  slug: "productShowcase",
  labels: { singular: "Product Showcase", plural: "Product Showcases" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "tabs",
      options: [
        { label: "Interactive Workspace Tabs", value: "tabs" },
        { label: "Split Spotlight", value: "spotlight" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "tabs",
      type: "array",
      minRows: 1,
      fields: [
        { name: "key", type: "text", required: true },
        { name: "label", type: "text", required: true, localized: true },
        { name: "title", type: "text", required: true, localized: true },
        { name: "description", type: "textarea", required: true, localized: true },
        {
          name: "highlights",
          dbName: "hl",
          type: "array",
          fields: [{ name: "text", type: "text", required: true, localized: true }],
        },
        { name: "media", type: "upload", relationTo: "media" },
      ],
    },
    designOverrideFields(),
  ],
}
