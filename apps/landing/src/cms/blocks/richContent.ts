import type { Block } from "payload"

import { designOverrideFields, sectionMetaFields } from "../fields/designOverrideFields"

export const richContentBlock: Block = {
  slug: "richContent",
  labels: { singular: "Rich Content", plural: "Rich Content" },
  fields: [
    ...sectionMetaFields(),
    { name: "heading", type: "text", localized: true },
    {
      name: "content",
      type: "richText",
      required: true,
      localized: true,
    },
    designOverrideFields(),
  ],
}
