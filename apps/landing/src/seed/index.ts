import { getPayload } from "payload"

import config from "../payload.config"
import {
  SEED_DEFAULT_SEO,
  SEED_FAQS,
  SEED_FOOTER,
  SEED_HEADER,
  SEED_HOMEPAGE_BLOCKS,
  SEED_INDUSTRIES,
  SEED_INDUSTRIES_AR,
  SEED_MODULES,
  SEED_MODULES_AR,
  SEED_SITE_SETTINGS,
} from "./data"

export async function runSeed() {
  const payload = await getPayload({ config })

  // 1. Globals (en & ar)
  for (const locale of ["en", "ar"] as const) {
    await payload.updateGlobal({
      slug: "site-settings",
      locale,
      data: SEED_SITE_SETTINGS[locale] as never,
    })
    await payload.updateGlobal({
      slug: "default-seo",
      locale,
      data: SEED_DEFAULT_SEO[locale] as never,
    })
    await payload.updateGlobal({
      slug: "header-config",
      locale,
      data: SEED_HEADER[locale] as never,
    })
    await payload.updateGlobal({
      slug: "footer-config",
      locale,
      data: SEED_FOOTER[locale] as never,
    })
    await payload.updateGlobal({
      slug: "homepage-config",
      locale,
      data: { blocks: SEED_HOMEPAGE_BLOCKS[locale] } as never,
    })
  }

  // 2. Modules (upsert by key)
  for (const mod of SEED_MODULES) {
    const existing = await payload.find({
      collection: "modules",
      where: { key: { equals: mod.key } },
      limit: 1,
    })
    const ar = SEED_MODULES_AR[mod.key]
    if (existing.docs[0]) {
      const id = existing.docs[0].id
      await payload.update({
        collection: "modules",
        id,
        locale: "en",
        data: { ...mod, _status: "published" } as never,
      })
      if (ar) {
        await payload.update({
          collection: "modules",
          id,
          locale: "ar",
          data: { ...mod, ...ar, _status: "published" } as never,
        })
      }
    } else {
      const created = await payload.create({
        collection: "modules",
        locale: "en",
        data: { ...mod, _status: "published" } as never,
      })
      if (ar) {
        await payload.update({
          collection: "modules",
          id: created.id,
          locale: "ar",
          data: { ...mod, ...ar, _status: "published" } as never,
        })
      }
    }
  }

  // 3. Industries (upsert by key)
  for (const ind of SEED_INDUSTRIES) {
    const existing = await payload.find({
      collection: "industries",
      where: { key: { equals: ind.key } },
      limit: 1,
    })
    const ar = SEED_INDUSTRIES_AR[ind.key]
    if (existing.docs[0]) {
      const id = existing.docs[0].id
      await payload.update({
        collection: "industries",
        id,
        locale: "en",
        data: { ...ind, _status: "published" } as never,
      })
      if (ar) {
        await payload.update({
          collection: "industries",
          id,
          locale: "ar",
          data: { ...ind, ...ar, _status: "published" } as never,
        })
      }
    } else {
      const created = await payload.create({
        collection: "industries",
        locale: "en",
        data: { ...ind, _status: "published" } as never,
      })
      if (ar) {
        await payload.update({
          collection: "industries",
          id: created.id,
          locale: "ar",
          data: { ...ind, ...ar, _status: "published" } as never,
        })
      }
    }
  }

  // 4. FAQs (upsert by order)
  for (const faq of SEED_FAQS) {
    const existing = await payload.find({
      collection: "faqs",
      where: { order: { equals: faq.en.order } },
      limit: 1,
    })
    if (existing.docs[0]) {
      const id = existing.docs[0].id
      await payload.update({
        collection: "faqs",
        id,
        locale: "en",
        data: { ...faq.en, _status: "published" } as never,
      })
      await payload.update({
        collection: "faqs",
        id,
        locale: "ar",
        data: { ...faq.ar, _status: "published" } as never,
      })
    } else {
      const created = await payload.create({
        collection: "faqs",
        locale: "en",
        data: { ...faq.en, _status: "published" } as never,
      })
      await payload.update({
        collection: "faqs",
        id: created.id,
        locale: "ar",
        data: { ...faq.ar, _status: "published" } as never,
      })
    }
  }
}

const isMain = process.argv[1]?.endsWith("seed/index.ts")
if (isMain) {
  runSeed()
    .then(() => {
      console.log("Seed completed successfully.")
      process.exit(0)
    })
    .catch((err) => {
      console.error("Seed failed:", err)
      process.exit(1)
    })
}
