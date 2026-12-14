import type { Field } from "payload"

export function seoFields(): Field {
  return {
    name: "seo",
    label: "SEO & Metadata",
    type: "group",
    fields: [
      {
        name: "title",
        type: "text",
        localized: true,
        admin: { description: "Overrides the default page title for search engines." },
      },
      {
        name: "description",
        type: "textarea",
        localized: true,
        admin: { description: "Meta description (recommended 140-160 characters)." },
      },
      {
        name: "canonicalUrl",
        type: "text",
        localized: true,
        admin: { description: "Optional explicit canonical URL." },
      },
      {
        name: "ogTitle",
        type: "text",
        localized: true,
      },
      {
        name: "ogDescription",
        type: "textarea",
        localized: true,
      },
      {
        name: "ogImage",
        type: "upload",
        relationTo: "media",
      },
      {
        name: "noIndex",
        type: "checkbox",
        defaultValue: false,
        admin: { description: "Prevent search engines from indexing this page." },
      },
      {
        name: "noFollow",
        type: "checkbox",
        defaultValue: false,
      },
      {
        name: "structuredDataType",
        type: "select",
        defaultValue: "none",
        options: [
          { label: "None", value: "none" },
          { label: "SoftwareApplication", value: "SoftwareApplication" },
          { label: "FAQPage", value: "FAQPage" },
          { label: "Article", value: "Article" },
        ],
      },
    ],
  }
}
