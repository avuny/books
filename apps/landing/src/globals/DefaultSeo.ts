import type { GlobalConfig } from "payload"

import { authenticatedOnly } from "../cms/fields/access"
import { createGlobalRevalidateHook } from "../cms/fields/revalidate"

export const DefaultSeo: GlobalConfig = {
  slug: "default-seo",
  label: "Default SEO Settings",
  admin: { group: "Configuration" },
  access: {
    read: () => true,
    update: authenticatedOnly,
  },
  hooks: { afterChange: [createGlobalRevalidateHook()] },
  fields: [
    { name: "titleTemplate", type: "text", defaultValue: "%s | Avuny", localized: true },
    { name: "defaultTitle", type: "text", required: true, localized: true },
    { name: "defaultDescription", type: "textarea", required: true, localized: true },
    { name: "defaultOgImage", type: "upload", relationTo: "media" },
    { name: "twitterHandle", type: "text" },
    { name: "organizationName", type: "text", defaultValue: "Avuny", localized: true },
    { name: "organizationDescription", type: "textarea", localized: true },
  ],
}
