import type { GlobalConfig } from "payload"

import { pageBlocks } from "../cms/blocks"
import { authenticatedOnly } from "../cms/fields/access"
import { createGlobalRevalidateHook } from "../cms/fields/revalidate"
import { seoFields } from "../cms/fields/seoFields"

export const HomepageConfig: GlobalConfig = {
  slug: "homepage-config",
  label: "Homepage Configuration",
  admin: { group: "Configuration" },
  versions: { drafts: true },
  access: {
    read: () => true,
    update: authenticatedOnly,
  },
  hooks: { afterChange: [createGlobalRevalidateHook(["/en", "/ar"])] },
  fields: [
    {
      name: "blocks",
      type: "blocks",
      blocks: pageBlocks,
    },
    seoFields(),
  ],
}
