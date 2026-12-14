import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const featureGridBlock: Block = {
  slug: "featureGrid",
  labels: { singular: "Feature Grid", plural: "Feature Grids" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "bento",
      options: [
        { label: "Bento Grid", value: "bento" },
        { label: "3-Column Cards", value: "cards" },
        { label: "Compact List", value: "list" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "items",
      type: "array",
      fields: [
        { name: "icon", type: "text", defaultValue: "layers" },
        { name: "title", type: "text", required: true, localized: true },
        { name: "description", type: "textarea", required: true, localized: true },
        { name: "badge", type: "text", localized: true },
      ],
    },
    designOverrideFields(),
  ],
}
