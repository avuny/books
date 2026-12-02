import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const workflowStepsBlock: Block = {
  slug: "workflowSteps",
  labels: { singular: "Workflow Steps", plural: "Workflow Steps" },
  fields: [
    ...sectionMetaFields(),
    {
      name: "variant",
      type: "select",
      defaultValue: "timeline",
      options: [
        { label: "Horizontal Timeline", value: "timeline" },
        { label: "Vertical Steps", value: "vertical" },
      ],
    },
    { name: "eyebrow", type: "text", localized: true },
    { name: "heading", type: "text", required: true, localized: true },
    { name: "subheading", type: "textarea", localized: true },
    {
      name: "steps",
      type: "array",
      fields: [
        { name: "stepNumber", type: "text", required: true },
        { name: "icon", type: "text", defaultValue: "sparkles" },
        { name: "title", type: "text", required: true, localized: true },
        { name: "description", type: "textarea", required: true, localized: true },
      ],
    },
    designOverrideFields(),
  ],
}
