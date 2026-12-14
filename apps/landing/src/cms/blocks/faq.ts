import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const faqBlock: Block = {
  slug: "faq",
  labels: { singular: "FAQ", plural: "FAQs" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "accordion",
      options: [
        { label: "Accordion", value: "accordion" },
        { label: "Two-Column Cards", value: "grid" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "selectedFaqs",
      type: "relationship",
      relationTo: "faqs",
      hasMany: true,
      admin: { description: "Leave empty to display all published FAQs." },
    },
    designOverrideFields(),
  ],
}
