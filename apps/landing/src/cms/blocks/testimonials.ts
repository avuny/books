import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const testimonialsBlock: Block = {
  slug: "testimonials",
  labels: { singular: "Testimonials", plural: "Testimonials" },
  fields: [
    ...sectionMetaFields(),
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "selectedTestimonials",
      type: "relationship",
      relationTo: "testimonials",
      hasMany: true,
      admin: { description: "Hidden automatically if no published testimonials exist." },
    },
    designOverrideFields(),
  ],
}
