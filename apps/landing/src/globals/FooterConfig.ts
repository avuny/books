import type { GlobalConfig } from "payload"

import { authenticatedOnly } from "../cms/fields/access"
import { createGlobalRevalidateHook } from "../cms/fields/revalidate"

export const FooterConfig: GlobalConfig = {
  slug: "footer-config",
  label: "Footer Configuration",
  admin: { group: "Configuration" },
  access: {
    read: () => true,
    update: authenticatedOnly,
  },
  hooks: { afterChange: [createGlobalRevalidateHook()] },
  fields: [
    { name: "summary", type: "textarea", localized: true },
    {
      name: "columns",
      type: "array",
      fields: [
        { name: "title", type: "text", required: true, localized: true },
        {
          name: "links",
          type: "array",
          fields: [
            { name: "label", type: "text", required: true, localized: true },
            { name: "href", type: "text", required: true },
          ],
        },
      ],
    },
    {
      name: "legalLinks",
      type: "array",
      fields: [
        { name: "label", type: "text", required: true, localized: true },
        { name: "href", type: "text", required: true },
      ],
    },
  ],
}
