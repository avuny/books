import type { CollectionConfig } from "payload"

import { adminOnly, authenticatedOnly, publishedOnlyOrAdmin } from "../cms/fields/access"
import { createCollectionRevalidateHooks } from "../cms/fields/revalidate"
import { seoFields } from "../cms/fields/seoFields"

export const Articles: CollectionConfig = {
  slug: "articles",
  admin: {
    useAsTitle: "title",
    group: "Content",
    defaultColumns: ["title", "category", "publishedAt", "_status"],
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
  hooks: createCollectionRevalidateHooks(["/en/resources", "/ar/resources"]),
  fields: [
    { name: "title", type: "text", required: true, localized: true },
    { name: "slug", type: "text", required: true, unique: true, localized: true, index: true },
    { name: "excerpt", type: "textarea", required: true, localized: true },
    { name: "content", type: "richText", required: true, localized: true },
    { name: "category", type: "text", required: true, localized: true },
    { name: "authorName", type: "text", defaultValue: "Avuny Team" },
    { name: "publishedAt", type: "date", required: true },
    { name: "coverImage", type: "upload", relationTo: "media" },
    seoFields(),
  ],
}
