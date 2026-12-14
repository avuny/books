import type { CollectionConfig } from "payload"

import { adminOnly, authenticatedOnly, publishedOnlyOrAdmin } from "../cms/fields/access"
import { createCollectionRevalidateHooks } from "../cms/fields/revalidate"
import { seoFields } from "../cms/fields/seoFields"

export const Modules: CollectionConfig = {
  slug: "modules",
  admin: {
    useAsTitle: "name",
    group: "Platform Catalog",
    defaultColumns: ["name", "key", "tier", "order", "_status"],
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
  hooks: createCollectionRevalidateHooks(["/en", "/ar", "/en/modules", "/ar/modules"]),
  fields: [
    {
      type: "row",
      fields: [
        { name: "key", type: "text", required: true, unique: true, index: true },
        { name: "slug", type: "text", required: true, unique: true, localized: true, index: true },
        {
          name: "tier",
          type: "select",
          required: true,
          defaultValue: "business",
          options: [
            { label: "Core Platform", value: "core" },
            { label: "General Business", value: "business" },
            { label: "Industry Vertical", value: "industry" },
          ],
        },
        { name: "order", type: "number", defaultValue: 0 },
      ],
    },
    { name: "name", type: "text", required: true, localized: true },
    { name: "tagline", type: "text", required: true, localized: true },
    { name: "description", type: "textarea", required: true, localized: true },
    { name: "icon", type: "text", defaultValue: "boxes" },
    { name: "badge", type: "text", localized: true },
    {
      name: "capabilities",
      type: "array",
      fields: [{ name: "label", type: "text", required: true, localized: true }],
    },
    {
      name: "benefits",
      type: "array",
      fields: [
        { name: "title", type: "text", required: true, localized: true },
        { name: "description", type: "textarea", required: true, localized: true },
      ],
    },
    {
      name: "dependsOn",
      type: "array",
      fields: [{ name: "moduleKey", type: "text", required: true }],
    },
    { name: "media", type: "upload", relationTo: "media" },
    seoFields(),
  ],
}
