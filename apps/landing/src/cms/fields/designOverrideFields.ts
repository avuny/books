import type { Field } from "payload"

export function designOverrideFields(): Field {
  return {
    name: "designOverride",
    label: "Section Design & Layout",
    type: "group",
    admin: {
      description: "Optional validated visual overrides for this section.",
    },
    fields: [
      {
        type: "row",
        fields: [
          {
            name: "colorScheme",
            dbName: "cs",
            type: "select",
            defaultValue: "inherit",
            options: [
              { label: "Inherit Theme", value: "inherit" },
              { label: "Light Surface", value: "light" },
              { label: "Dark Surface", value: "dark" },
              { label: "Accent Highlight", value: "accent" },
            ],
          },
          {
            name: "backgroundVariant",
            dbName: "bg",
            type: "select",
            defaultValue: "default",
            options: [
              { label: "Default", value: "default" },
              { label: "Muted Surface", value: "surface" },
              { label: "Subtle Gradient", value: "gradient" },
              { label: "Grid Pattern", value: "grid" },
            ],
          },
          {
            name: "containerWidth",
            dbName: "cw",
            type: "select",
            defaultValue: "default",
            options: [
              { label: "Default", value: "default" },
              { label: "Narrow", value: "narrow" },
              { label: "Wide", value: "wide" },
              { label: "Full Bleed", value: "full" },
            ],
          },
        ],
      },
      {
        type: "row",
        fields: [
          {
            name: "paddingY",
            dbName: "py",
            type: "select",
            defaultValue: "default",
            options: [
              { label: "Default", value: "default" },
              { label: "Compact", value: "compact" },
              { label: "Comfortable", value: "comfortable" },
              { label: "Spacious", value: "spacious" },
            ],
          },
          {
            name: "textAlign",
            dbName: "ta",
            type: "select",
            defaultValue: "inherit",
            options: [
              { label: "Inherit", value: "inherit" },
              { label: "Start (LTR Left / RTL Right)", value: "start" },
              { label: "Center", value: "center" },
            ],
          },
          {
            name: "mediaPosition",
            dbName: "mp",
            type: "select",
            defaultValue: "end",
            options: [
              { label: "End (Right in LTR / Left in RTL)", value: "end" },
              { label: "Start (Left in LTR / Right in RTL)", value: "start" },
              { label: "Bottom", value: "bottom" },
            ],
          },
        ],
      },
      {
        type: "row",
        fields: [
          {
            name: "cardStyle",
            dbName: "cd",
            type: "select",
            defaultValue: "inherit",
            options: [
              { label: "Inherit", value: "inherit" },
              { label: "Elevated", value: "elevated" },
              { label: "Bordered", value: "bordered" },
              { label: "Soft Surface", value: "soft" },
            ],
          },
          {
            name: "animation",
            dbName: "am",
            type: "select",
            defaultValue: "inherit",
            options: [
              { label: "Inherit", value: "inherit" },
              { label: "None", value: "none" },
              { label: "Fade", value: "fade" },
              { label: "Slide Up", value: "slideUp" },
              { label: "Stagger", value: "stagger" },
            ],
          },
        ],
      },
    ],
  }
}

export function sectionMetaFields(): Field[] {
  return [
    {
      type: "row",
      fields: [
        {
          name: "enabled",
          type: "checkbox",
          defaultValue: true,
          admin: { description: "Uncheck to hide this section without deleting it." },
        },
        {
          name: "anchorId",
          type: "text",
          admin: { description: "Optional HTML id for anchor links (e.g. pricing, faq)." },
        },
      ],
    },
  ]
}
