import type { Field } from "payload"

export function ctaField(name: string, label: string, required = false): Field {
  return {
    name,
    label,
    type: "group",
    fields: [
      {
        name: "label",
        type: "text",
        localized: true,
        required,
      },
      {
        name: "href",
        type: "text",
        required,
      },
      {
        name: "variant",
        type: "select",
        defaultValue: "primary",
        options: [
          { label: "Primary", value: "primary" },
          { label: "Secondary", value: "secondary" },
          { label: "Outline", value: "outline" },
          { label: "Ghost", value: "ghost" },
        ],
      },
      {
        name: "openInNewTab",
        type: "checkbox",
        defaultValue: false,
      },
    ],
  }
}
