import type { Block } from "payload"

import { ctaField } from "../fields/ctaFields"
import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const industryGridBlock: Block = {
  slug: "industryGrid",
  labels: { singular: "Industry Grid", plural: "Industry Grids" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "cards",
      options: [
        { label: "Interactive Industry Cards", value: "cards" },
        { label: "Compact Directory", value: "directory" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "selectedIndustries",
      type: "relationship",
      relationTo: "industries",
      hasMany: true,
      admin: { description: "Leave empty to display all published industries." },
    },
    ctaField("cta", "Section CTA", false),
    designOverrideFields(),
  ],
}
