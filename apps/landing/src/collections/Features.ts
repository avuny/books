import type { CollectionConfig } from "payload"

import { adminOnly, authenticatedOnly, publishedOnlyOrAdmin } from "../cms/fields/access"
import { createCollectionRevalidateHooks } from "../cms/fields/revalidate"

export const Features: CollectionConfig = {
  slug: "features",
  admin: {
    useAsTitle: "title",
    group: "Platform Catalog",
    defaultColumns: ["title", "category", "order", "_status"],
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
  hooks: createCollectionRevalidateHooks(["/en", "/ar"]),
  fields: [
    { name: "title", type: "text", required: true, localized: true },
    { name: "description", type: "textarea", required: true, localized: true },
    { name: "icon", type: "text", defaultValue: "check-circle" },
    { name: "category", type: "text", localized: true },
    { name: "module", type: "relationship", relationTo: "modules" },
    { name: "highlight", type: "checkbox", defaultValue: false },
    { name: "order", type: "number", defaultValue: 0 },
    { name: "media", type: "upload", relationTo: "media" },
  ],
}
