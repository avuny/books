import type { APIRequestContext } from "@playwright/test"
import {
  SITE_SETTINGS_DEFAULTS,
  type SiteSettingsDocument,
} from "@avuny/contracts/platform-admin"

/**
 * The API is its own origin in the capture environment, so the seeds talk to it rather than to the
 * app. Defined here and imported by the spec, so there is one default rather than two.
 */
export const CAPTURE_API_URL = process.env.PLATFORM_API_URL ?? "http://localhost:8788"

/**
 * The documents the capture run stores before it photographs a screen.
 *
 * A screen that reads a stored document has to be captured holding one: an empty form proves the
 * screen renders, not that it loads what was saved, and a list only shows its move and remove
 * controls once it holds rows. Keeping the seeds here rather than inline in the spec means the next
 * screen costs a path and a values entry instead of its own block of requests.
 */

/**
 * A fixture phone number for the seeded documents.
 *
 * Not a diallable number: Egyptian mobile prefixes are 10, 11, 12 and 15, so a 000 prefix cannot
 * reach anyone. Phone numbers do not appear in repo files, and a plausible placeholder is worse than
 * an impossible one because it reads as real to anyone scanning the file.
 */
const FIXTURE_PHONE = "+20 000 000 0000"

/**
 * The settings document the settings screen reads, built from the contract defaults the way the
 * block seeds build from `SITE_BLOCK_DEFAULTS`: start from `SITE_SETTINGS_DEFAULTS` and override
 * only the fields the captured screen reads. A field the contract gains flows in from the defaults
 * instead of invalidating a hand-written copy, and the `SiteSettingsDocument` annotation makes a
 * removed overridden field a type error here rather than a refused seed PUT in the capture job.
 * Both locales carry text because these are content fields for a bilingual product, even though
 * the admin app itself is English only (Q22).
 */
const SEED_SETTINGS: SiteSettingsDocument = {
  ...SITE_SETTINGS_DEFAULTS,
  brand: {
    name: { en: "Avuny", ar: "\u0623\u0641\u0648\u0646\u064a" },
    tagline: {
      en: "One price for the whole back office.",
      ar: "\u0633\u0639\u0631 \u0648\u0627\u062d\u062f \u0644\u0643\u0644 \u0623\u0639\u0645\u0627\u0644\u0643.",
    },
  },
  contact: {
    email: "hello@avuny.example",
    phone: FIXTURE_PHONE,
    address: {
      en: "12 Nile Street, Giza",
      ar: "\u0661\u0662 \u0634\u0627\u0631\u0639 \u0627\u0644\u0646\u064a\u0644\u060c \u0627\u0644\u062c\u064a\u0632\u0629",
    },
  },
  social: [{ platform: "x", url: "https://x.com/avuny" }],
  navigation: [
    { label: { en: "Plans", ar: "\u0627\u0644\u062e\u0637\u0637" }, href: "/plans" },
  ],
  footer: {
    note: {
      en: "Avuny. All rights reserved.",
      ar: "\u0623\u0641\u0648\u0646\u064a. \u062c\u0645\u064a\u0639 \u0627\u0644\u062d\u0642\u0648\u0642 \u0645\u062d\u0641\u0648\u0638\u0629.",
    },
    columns: [
      {
        heading: { en: "Product", ar: "\u0627\u0644\u0645\u0646\u062a\u062c" },
        links: [
          { label: { en: "Plans", ar: "\u0627\u0644\u062e\u0637\u0637" }, href: "/plans" },
        ],
      },
    ],
  },
  defaultSeo: {
    title: {
      en: "Avuny: the whole back office, one price",
      ar: "\u0623\u0641\u0648\u0646\u064a: \u0643\u0644 \u0627\u0644\u0639\u0645\u0644 \u0627\u0644\u062e\u0644\u0641\u064a \u0628\u0633\u0639\u0631 \u0648\u0627\u062d\u062f",
    },
    description: {
      en: "Modules, plans and invoices, set up once and shared by every organization.",
      ar: "\u0648\u062d\u062f\u0627\u062a \u0648\u062e\u0637\u0637 \u0648\u0641\u0648\u0627\u062a\u064a\u0631\u060c \u062a\u064f\u0636\u0628\u0637 \u0645\u0631\u0629 \u0648\u0627\u062d\u062f\u0629.",
    },
    ogImageUrl: null,
  },
}

/**
 * The new-organization defaults (#1088). Stored so the settings screen is photographed holding
 * values: an empty form proves the screen renders, not that it loads the row it saved.
 */
const SEED_NEW_ORG_DEFAULTS = {
  defaultPlanCode: "free",
  trialDays: 14,
  defaultAppMode: "inventory",
} as const

/**
 * The marketing copy of a plan, which the plan editor reads from the plan's draft version. Both
 * locales carry text for the same reason as the settings, and the bullets are catalog keys rather
 * than display names (LR8), so a rename in the catalog follows through.
 */
const SEED_PLAN_MARKETING = {
  tagline: {
    en: "The whole back office, one price.",
    ar: "\u0643\u0644 \u0627\u0644\u0639\u0645\u0644 \u0627\u0644\u062e\u0644\u0641\u064a \u0628\u0633\u0639\u0631 \u0648\u0627\u062d\u062f.",
  },
  badge: { en: "Most popular", ar: "\u0627\u0644\u0623\u0643\u062b\u0631 \u0634\u064a\u0648\u0639\u0627\u064b" },
  isHighlighted: true,
  ctaLabel: { en: "Start free", ar: "\u0627\u0628\u062f\u0623 \u0645\u062c\u0627\u0646\u0627\u064b" },
  ctaTarget: "/sign-up",
  bullets: ["module.inventory", "module.sales"],
} as const

/** A document the capture run can store, named by what the admin screen calls it. */
export type SeedDocumentType = "siteSettings" | "planMarketing" | "newOrgDefaults"

export type SeedContext = {
  /** Plan marketing is addressed by the plan it belongs to, which the capture finds on the list. */
  planId?: string
}

type SeedDefinition = {
  /** Named in the error, so a red capture run says which document it could not store. */
  what: string
  method: "POST" | "PUT"
  path: (context: SeedContext) => string
  /** Most routes take the document bare; the settings route wraps it in `data`. */
  body: (values: unknown) => unknown
}

const SEEDS: Record<SeedDocumentType, SeedDefinition> = {
  siteSettings: {
    what: "the site settings",
    method: "PUT",
    path: () => "/platform-site/settings/site",
    body: (values) => ({ data: values }),
  },
  newOrgDefaults: {
    what: "the new organization defaults",
    method: "PUT",
    path: () => "/platform-settings/new-org-defaults",
    body: (values) => values,
  },
  planMarketing: {
    what: "the plan marketing copy",
    method: "PUT",
    path: (context) => {
      if (!context.planId) throw new Error("plan marketing needs a plan id to seed against")
      return `/platform-plan-marketing/${context.planId}`
    },
    body: (values) => values,
  },
}

const VALUES: Record<SeedDocumentType, unknown> = {
  siteSettings: SEED_SETTINGS,
  newOrgDefaults: SEED_NEW_ORG_DEFAULTS,
  planMarketing: SEED_PLAN_MARKETING,
}

/**
 * Refuse to seed anything but a local API.
 *
 * Every seed is a PUT over whatever document already sits at that path, so a capture run pointed at a
 * shared or production environment would rewrite its site settings, its comparison matrix and its plan
 * copy as a side effect of taking a screenshot, and nothing would report it. The guard lives here rather
 * than in each caller so every seed, present and future, inherits it.
 */
function assertLocalApi(): void {
  const host = new URL(CAPTURE_API_URL).hostname
  if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
    throw new Error(
      `refusing to seed ${CAPTURE_API_URL}: seeds replace stored documents, so they run only against a local API`
    )
  }
}

/**
 * Store one seed document, or throw with the status and the API's own message.
 *
 * `values` overrides the registered document for the rare screen that needs different content; the
 * usual call is just the type, plus the context a path needs.
 */
export async function seedDocument(
  request: APIRequestContext,
  type: SeedDocumentType,
  context: SeedContext & { values?: unknown } = {}
): Promise<void> {
  assertLocalApi()
  const seed = SEEDS[type]
  const values = context.values ?? VALUES[type]
  const response = await request.fetch(`${CAPTURE_API_URL}/api${seed.path(context)}`, {
    method: seed.method,
    data: seed.body(values) as Record<string, unknown>,
  })
  if (!response.ok()) {
    throw new Error(
      `could not seed ${seed.what}: ${response.status()} ${await response.text()}`
    )
  }
}
