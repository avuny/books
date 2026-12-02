import type { CollectionConfig } from "payload"

import { adminOnly, authenticatedOnly, publishedOnlyOrAdmin } from "../cms/fields/access"
import { createCollectionRevalidateHooks } from "../cms/fields/revalidate"

export const Testimonials: CollectionConfig = {
  slug: "testimonials",
  admin: {
    useAsTitle: "authorName",
    group: "Content",
    description: "Only publish real, verified customer testimonials.",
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
    { name: "quote", type: "textarea", required: true, localized: true },
    { name: "authorName", type: "text", required: true },
    { name: "authorRole", type: "text", required: true, localized: true },
    { name: "company", type: "text", required: true },
    { name: "avatar", type: "upload", relationTo: "media" },
    { name: "featured", type: "checkbox", defaultValue: false },
  ],
}
