import type { CollectionConfig } from "payload"

import { adminOnly, authenticatedOnly, publishedOnlyOrAdmin } from "../cms/fields/access"
import { createCollectionRevalidateHooks } from "../cms/fields/revalidate"
import { seoFields } from "../cms/fields/seoFields"

export const Industries: CollectionConfig = {
  slug: "industries",
  admin: {
    useAsTitle: "name",
    group: "Platform Catalog",
    defaultColumns: ["name", "key", "readiness", "order", "_status"],
  },
  versions: {
    drafts: true,
  },
  access: {
    read: publishedOnlyOrAdmin,
    create: authenticatedOnly,
    update: authenticatedOnly,
    delete: adminOnly,
  },
  hooks: createCollectionRevalidateHooks(["/en", "/ar", "/en/industries", "/ar/industries"]),
  fields: [
    {
      type: "row",
      fields: [
        { name: "key", type: "text", required: true, unique: true, index: true },
        { name: "slug", type: "text", required: true, unique: true, localized: true, index: true },
        {
          name: "readiness",
          type: "select",
          defaultValue: "available",
          required: true,
          options: [
            { label: "Available Preset", value: "available" },
            { label: "Planned Roadmap", value: "planned" },
          ],
        },
        { name: "order", type: "number", defaultValue: 0 },
      ],
    },
    { name: "name", type: "text", required: true, localized: true },
    { name: "tagline", type: "text", required: true, localized: true },
    { name: "description", type: "textarea", required: true, localized: true },
    { name: "icon", type: "text", defaultValue: "building-2" },
    {
      name: "niches",
      type: "array",
      fields: [{ name: "label", type: "text", required: true, localized: true }],
    },
    {
      name: "workflows",
      type: "array",
      fields: [
        { name: "title", type: "text", required: true, localized: true },
        { name: "description", type: "textarea", required: true, localized: true },
      ],
    },
    {
      name: "recommendedModules",
      type: "relationship",
      relationTo: "modules",
      hasMany: true,
    },
    { name: "media", type: "upload", relationTo: "media" },
    seoFields(),
  ],
}
