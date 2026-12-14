import type { Block } from "payload"

import { ctaField } from "../fields/ctaFields"
import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const moduleGridBlock: Block = {
  slug: "moduleGrid",
  labels: { singular: "Module Grid", plural: "Module Grids" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "grouped",
      options: [
        { label: "Grouped by Tier (Core / Business / Industry)", value: "grouped" },
        { label: "Unified Filterable Grid", value: "grid" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "tierFilter",
      type: "select",
      defaultValue: "all",
      options: [
        { label: "All Tiers", value: "all" },
        { label: "Core Only", value: "core" },
        { label: "General Business Only", value: "business" },
        { label: "Industry Only", value: "industry" },
      ],
    },
    {
      name: "selectedModules",
      type: "relationship",
      relationTo: "modules",
      hasMany: true,
      admin: { description: "Leave empty to automatically display all published modules matching the tier filter." },
    },
    ctaField("cta", "Section CTA", false),
    designOverrideFields(),
  ],
}
