import type { Block } from "payload"

import { ctaField } from "../fields/ctaFields"
import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const integrationsBlock: Block = {
  slug: "integrations",
  labels: { singular: "Integrations", plural: "Integrations" },
  fields: [
    ...sectionMetaFields(),
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "selectedIntegrations",
      type: "relationship",
      relationTo: "integrations",
      hasMany: true,
      admin: { description: "Leave empty to display all verified published integrations." },
    },
    ctaField("cta", "Section CTA", false),
    designOverrideFields(),
  ],
}
