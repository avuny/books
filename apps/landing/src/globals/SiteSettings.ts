import type { GlobalConfig } from "payload"

import { authenticatedOnly } from "../cms/fields/access"
import { createGlobalRevalidateHook } from "../cms/fields/revalidate"

export const SiteSettings: GlobalConfig = {
  slug: "site-settings",
  label: "Site Settings",
  admin: { group: "Configuration" },
  access: {
    read: () => true,
    update: authenticatedOnly,
  },
  hooks: { afterChange: [createGlobalRevalidateHook()] },
  fields: [
    { name: "siteName", type: "text", required: true, localized: true },
    { name: "tagline", type: "text", required: true, localized: true },
    { name: "logo", type: "upload", relationTo: "media" },
    { name: "logoDark", type: "upload", relationTo: "media" },
    { name: "contactEmail", type: "email" },
    { name: "appLoginUrl", type: "text", defaultValue: "/en" },
    { name: "appSignupUrl", type: "text", defaultValue: "/en" },
    {
      name: "announcementBar",
      type: "group",
      fields: [
        { name: "enabled", type: "checkbox", defaultValue: false },
        { name: "text", type: "text", localized: true },
        { name: "href", type: "text" },
      ],
    },
    {
      name: "socialLinks",
      type: "array",
      fields: [
        { name: "platform", type: "text", required: true },
        { name: "url", type: "text", required: true },
      ],
    },
    { name: "copyrightText", type: "text", localized: true },
  ],
}
