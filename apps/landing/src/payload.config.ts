import path from "node:path"
import { fileURLToPath } from "node:url"

import { postgresAdapter } from "@payloadcms/db-postgres"
import { lexicalEditor } from "@payloadcms/richtext-lexical"
import { buildConfig } from "payload"
import sharp from "sharp"

import { Articles } from "./collections/Articles"
import { FAQs } from "./collections/FAQs"
import { Features } from "./collections/Features"
import { Industries } from "./collections/Industries"
import { Integrations } from "./collections/Integrations"
import { Media } from "./collections/Media"
import { Modules } from "./collections/Modules"
import { Pages } from "./collections/Pages"
import { Testimonials } from "./collections/Testimonials"
import { Users } from "./collections/Users"
import { DefaultSeo } from "./globals/DefaultSeo"
import { DesignSettings } from "./globals/DesignSettings"
import { FooterConfig } from "./globals/FooterConfig"
import { HeaderConfig } from "./globals/HeaderConfig"
import { HomepageConfig } from "./globals/HomepageConfig"
import { SiteSettings } from "./globals/SiteSettings"

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: "— Avuny CMS",
    },
  },
  collections: [
    Pages,
    Modules,
    Industries,
    Features,
    Integrations,
    Articles,
    FAQs,
    Testimonials,
    Media,
    Users,
  ],
  globals: [
    HomepageConfig,
    SiteSettings,
    DesignSettings,
    HeaderConfig,
    FooterConfig,
    DefaultSeo,
  ],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || "dev-only-payload-secret-change-in-prod",
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: postgresAdapter({
    pool: {
      connectionString:
        process.env.DATABASE_URI ||
        process.env.DATABASE_URL ||
        "postgresql://postgres:postgres@127.0.0.1:5432/avuny_landing",
    },
    push: process.env.NODE_ENV !== "production",
  }),
  localization: {
    locales: [
      { label: "English", code: "en" },
      { label: "العربية", code: "ar", rtl: true },
    ],
    defaultLocale: "en",
    fallback: true,
  },
  sharp,
})
