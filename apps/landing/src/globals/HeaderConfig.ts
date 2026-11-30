import type { GlobalConfig } from "payload"

import { authenticatedOnly } from "../cms/fields/access"
import { ctaField } from "../cms/fields/ctaFields"
import { createGlobalRevalidateHook } from "../cms/fields/revalidate"

export const HeaderConfig: GlobalConfig = {
  slug: "header-config",
  label: "Header & Navigation",
  admin: { group: "Configuration" },
  access: {
    read: () => true,
    update: authenticatedOnly,
  },
  hooks: { afterChange: [createGlobalRevalidateHook()] },
  fields: [
    {
      type: "row",
      fields: [
        { name: "sticky", type: "checkbox", defaultValue: true },
        { name: "showLanguageSwitcher", type: "checkbox", defaultValue: true },
        { name: "showThemeToggle", type: "checkbox", defaultValue: true },
      ],
    },
    {
      name: "navItems",
      type: "array",
      fields: [
        { name: "label", type: "text", required: true, localized: true },
        { name: "href", type: "text", required: true },
        {
          name: "children",
          type: "array",
          fields: [
            { name: "label", type: "text", required: true, localized: true },
            { name: "description", type: "text", localized: true },
            { name: "href", type: "text", required: true },
          ],
        },
      ],
    },
    ctaField("loginCta", "Login Link", false),
    ctaField("primaryCta", "Primary Header CTA", false),
  ],
}
