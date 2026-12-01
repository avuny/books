import type { CollectionConfig } from "payload"

import { pageBlocks } from "../cms/blocks"
import { adminOnly, authenticatedOnly, publishedOnlyOrAdmin } from "../cms/fields/access"
import { createCollectionRevalidateHooks } from "../cms/fields/revalidate"
import { seoFields } from "../cms/fields/seoFields"

export const Pages: CollectionConfig = {
  slug: "pages",
  admin: {
    useAsTitle: "title",
    group: "Content",
    defaultColumns: ["title", "slug", "_status", "updatedAt"],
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
    {
      name: "title",
      type: "text",
      required: true,
      localized: true,
    },
    {
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      localized: true,
      index: true,
      admin: { description: "URL path segment (use 'home' for the landing page)." },
    },
    {
      name: "layout",
      type: "blocks",
      blocks: pageBlocks,
    },
    seoFields(),
  ],
}
