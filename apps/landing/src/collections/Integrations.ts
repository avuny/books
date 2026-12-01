import type { CollectionConfig } from "payload"

import { adminOnly, authenticatedOnly, publishedOnlyOrAdmin } from "../cms/fields/access"
import { createCollectionRevalidateHooks } from "../cms/fields/revalidate"
import { seoFields } from "../cms/fields/seoFields"

export const Integrations: CollectionConfig = {
  slug: "integrations",
  admin: {
    useAsTitle: "name",
    group: "Platform Catalog",
    defaultColumns: ["name", "category", "verified", "_status"],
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
  hooks: createCollectionRevalidateHooks(["/en", "/ar", "/en/integrations", "/ar/integrations"]),
  fields: [
    { name: "name", type: "text", required: true, localized: true },
    { name: "slug", type: "text", required: true, unique: true, localized: true, index: true },
    { name: "category", type: "text", required: true, localized: true },
    { name: "description", type: "textarea", required: true, localized: true },
    {
      name: "verified",
      type: "checkbox",
      defaultValue: true,
      admin: { description: "Only verified integrations should be published." },
    },
    { name: "icon", type: "text", defaultValue: "plug" },
    { name: "docsUrl", type: "text" },
    { name: "logo", type: "upload", relationTo: "media" },
    { name: "order", type: "number", defaultValue: 0 },
    seoFields(),
  ],
}
