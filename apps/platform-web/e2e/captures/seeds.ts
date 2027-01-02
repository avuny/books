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

/**
 * The Business Application the capture run photographs in the editor.
 *
 * The editor offers a revert only on a published version with no open draft, so that is the state
 * this seeds: a published version and no draft. Seeded through the API rather than a database
 * fixture, so the captured screen holds what an admin would actually see rather than rows a
 * fixture put there. The key is fixed and the seeding is idempotent, so a second run reuses the
 * application the first one published instead of adding a row to the list the same run photographs.
 */
const SEEDED_APPLICATION_KEY = "capture-revert"
const SEEDED_MODE_KEY = "sales"
const SEEDED_SECTION_KEY = "daily"

const baUrl = (path: string) =>
  `${CAPTURE_API_URL}/api/platform-business-applications${path}`

const expectOk = async (
  response: { ok(): boolean; status(): number; text(): Promise<string> },
  what: string
) => {
  if (!response.ok()) {
    throw new Error(`could not ${what}: ${response.status()} ${await response.text()}`)
  }
}

const readApplication = async (
  request: APIRequestContext,
  applicationId: string
) => {
  const response = await request.get(baUrl(`/${applicationId}`))
  await expectOk(response, "read the seeded application")
  const body = (await response.json()) as {
    data?: { versions?: { id: string; status: string }[] }
  }
  return body.data?.versions ?? []
}

/**
 * A draft with one mode, one section and one catalog module: the smallest composition that
 * validates, so the publish below is refused for no reason the capture is not about.
 */
const fillDraft = async (request: APIRequestContext, applicationId: string) => {
  const catalog = await request.get(
    `${CAPTURE_API_URL}/api/platform-business-application-catalog`
  )
  await expectOk(catalog, "read the application module catalog")
  const catalogBody = (await catalog.json()) as {
    data?: { modules?: { key?: string }[] }
  }
  const moduleKey = (catalogBody.data?.modules ?? [])
    .map((module) => module.key)
    .find((key): key is string => Boolean(key))
  if (!moduleKey) {
    throw new Error("the application catalog is empty, so no composition can be seeded")
  }

  const allowList = await request.put(baUrl(`/${applicationId}/draft/modules`), {
    data: { moduleKeys: [moduleKey] },
  })
  await expectOk(allowList, "seed the draft's module allow-list")

  const mode = await request.put(
    baUrl(`/${applicationId}/draft/modes/${SEEDED_MODE_KEY}`),
    {
      data: {
        label: { en: "Sales", ar: "\u0627\u0644\u0645\u0628\u064a\u0639\u0627\u062a" },
        icon: "shopping-cart",
        order: 0,
        layout: "standard",
        isDefault: true,
      },
    }
  )
  await expectOk(mode, "seed the draft's mode")

  const section = await request.put(
    baUrl(`/${applicationId}/draft/modes/${SEEDED_MODE_KEY}/sections/${SEEDED_SECTION_KEY}`),
    {
      data: {
        label: { en: "Daily", ar: "\u0627\u0644\u064a\u0648\u0645\u064a\u0629" },
        icon: "calendar",
        order: 0,
      },
    }
  )
  await expectOk(section, "seed the draft's section")

  const assignment = await request.put(
    baUrl(
      `/${applicationId}/draft/modes/${SEEDED_MODE_KEY}/sections/${SEEDED_SECTION_KEY}/modules/${moduleKey}`
    ),
    { data: { order: 0 } }
  )
  await expectOk(assignment, "assign the catalog module to the section")
}

export async function seedPublishedBusinessApplication(
  request: APIRequestContext,
  seeded: { key: string; labelEn: string; labelAr: string } = {
    key: SEEDED_APPLICATION_KEY,
    labelEn: "Capture Revert",
    labelAr: "\u0644\u0642\u0637\u0629 \u0627\u0644\u0627\u0633\u062a\u0631\u062c\u0627\u0639",
  }
): Promise<{ applicationId: string }> {
  assertLocalApi()

  const list = await request.get(baUrl(""))
  await expectOk(list, "list the business applications")
  const listed = (await list.json()) as {
    data?: { applications?: { id: string; key: string }[] }
  }
  const existing = (listed.data?.applications ?? []).find(
    (application) => application.key === seeded.key
  )

  let applicationId = existing?.id
  if (!applicationId) {
    const created = await request.post(baUrl(""), {
      data: {
        key: seeded.key,
        label: { en: seeded.labelEn, ar: seeded.labelAr },
        description: {
          en: "The application the capture run photographs in the editor.",
          ar: "\u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0627\u0644\u0630\u064a \u062a\u0635\u0648\u0631\u0647 \u062c\u0644\u0633\u0629 \u0627\u0644\u0644\u0642\u0637\u0627\u062a.",
        },
        icon: "layers",
      },
    })
    await expectOk(created, "create the capture application")
    const body = (await created.json()) as { data?: { application?: { id: string } } }
    applicationId = body.data?.application?.id
    if (!applicationId) {
      throw new Error("the created application came back without an id")
    }
  }

  const versions = await readApplication(request, applicationId)
  const draft = versions.find((version) => version.status === "draft")
  const published = versions.some((version) => version.status === "published")
  if (published && !draft) return { applicationId }

  if (!draft) {
    throw new Error(
      `the seeded application has neither a draft nor a published version (${versions.length} versions)`
    )
  }

  await fillDraft(request, applicationId)
  const publish = await request.post(
    baUrl(`/${applicationId}/versions/${draft.id}/publish`),
    { data: { reason: "Capture fixture: the state the editor's revert control needs." } }
  )
  await expectOk(publish, "publish the seeded application")
  return { applicationId }
}

/**
 * The organisation record's app-type section (#1772), photographed holding
 * real data: a seeded app type, the seeded published application classified
 * into it, and the first organisation carrying that type with the
 * application assigned. Idempotent across viewports: an organisation that
 * already carries an active assignment is left as it is (the section still
 * shows its current type and picker), because changing a type under an
 * assignment is exactly what the server refuses.
 */
const SEEDED_APP_TYPE_KEY = "capture-erp"
// A second seeded type with no applications (#1772 criteria 6-7): the
// app-types list capture has to show the empty state ("No business
// applications yet") as a valid row, not only the populated Capture ERP row.
const SEEDED_EMPTY_APP_TYPE_KEY = "capture-empty"

export async function seedOrganizationAppType(
  request: APIRequestContext,
  applicationId: string
): Promise<{ organizationId: string }> {
  assertLocalApi()
  const api = (path: string) => `${CAPTURE_API_URL}/api${path}`

  const types = await request.get(api("/platform-app-types"))
  await expectOk(types, "list the app types")
  const listedTypes = (await types.json()) as {
    data?: { items?: { id: string; key: string }[] }
  }
  let appTypeId = (listedTypes.data?.items ?? []).find(
    (type) => type.key === SEEDED_APP_TYPE_KEY
  )?.id
  if (!appTypeId) {
    const created = await request.post(api("/platform-app-types"), {
      data: {
        key: SEEDED_APP_TYPE_KEY,
        name: { en: "Capture ERP", ar: "تخطيط موارد الالتقاط" },
      },
    })
    await expectOk(created, "create the capture app type")
    const body = (await created.json()) as {
      data?: { appType?: { id: string } }
    }
    appTypeId = body.data?.appType?.id
    if (!appTypeId)
      throw new Error("the created app type came back without an id")
  }
  if (
    !(listedTypes.data?.items ?? []).some(
      (type) => type.key === SEEDED_EMPTY_APP_TYPE_KEY
    )
  ) {
    const createdEmpty = await request.post(api("/platform-app-types"), {
      data: {
        key: SEEDED_EMPTY_APP_TYPE_KEY,
        name: { en: "Capture Empty", ar: "نوع التقاط فارغ" },
      },
    })
    await expectOk(createdEmpty, "create the empty capture app type")
  }

  // Classify the seeded application into the type (appTypeId rides the
  // application update payload, with its current label/description/icon).
  const detail = await request.get(baUrl(`/${applicationId}`))
  await expectOk(detail, "read the seeded application")
  const detailBody = (await detail.json()) as {
    data?: {
      application?: {
        label: { en: string; ar: string }
        description: { en: string; ar: string }
        icon: string
        appTypeId: string | null
      }
      versions?: { id: string; status: string; versionNumber: number | null }[]
    }
  }
  const application = detailBody.data?.application
  if (!application) throw new Error("the seeded application came back empty")
  if (application.appTypeId !== appTypeId) {
    const classified = await request.patch(baUrl(`/${applicationId}`), {
      data: {
        label: application.label,
        description: application.description,
        icon: application.icon,
        appTypeId,
      },
    })
    await expectOk(classified, "classify the seeded application")
  }
  const published = (detailBody.data?.versions ?? [])
    .filter((version) => version.status === "published")
    .sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0))[0]

  const organizations = await request.get(
    api("/platform-organizations?limit=1")
  )
  await expectOk(organizations, "list the organizations")
  const listedOrgs = (await organizations.json()) as {
    data?: { items?: { id: string }[] }
  }
  const organizationId = listedOrgs.data?.items?.[0]?.id
  if (!organizationId) {
    throw new Error("no organization exists, so its record cannot be captured")
  }

  const assignments = await request.get(
    api(`/platform-organizations/${organizationId}/business-applications`)
  )
  await expectOk(assignments, "list the organization's assignments")
  const listedAssignments = (await assignments.json()) as {
    data?: {
      assignments?: { status: string; applicationId: string }[]
    }
  }
  const hasActive = (listedAssignments.data?.assignments ?? []).some(
    (assignment) => assignment.status === "active"
  )
  if (!hasActive) {
    const typed = await request.put(
      api(`/platform-organizations/${organizationId}/app-type`),
      { data: { appTypeId } }
    )
    await expectOk(typed, "set the organization's app type")
    if (published) {
      const assigned = await request.put(
        api(
          `/platform-organizations/${organizationId}/business-applications/${applicationId}`
        ),
        { data: { versionId: published.id, makePrimary: true } }
      )
      await expectOk(assigned, "assign the seeded application")
    }
  }

  // #989 slice 2: the capture must show a primary row AND a non-primary row
  // (make-primary/remove actions, primary-remove explanation), so a second
  // published application is classified into the same type and assigned
  // without makePrimary. Idempotent: skipped once it is actively assigned.
  const secondary = await seedPublishedBusinessApplication(request, {
    key: "capture-secondary",
    labelEn: "Capture Secondary",
    labelAr: "\u0627\u0644\u062b\u0627\u0646\u0648\u064a",
  })
  const secondaryDetail = await request.get(baUrl(`/${secondary.applicationId}`))
  await expectOk(secondaryDetail, "read the secondary seeded application")
  const secondaryBody = (await secondaryDetail.json()) as {
    data?: {
      application?: {
        label: { en: string; ar: string }
        description: { en: string; ar: string }
        icon: string
        appTypeId: string | null
      }
      versions?: { id: string; status: string; versionNumber: number | null }[]
    }
  }
  const secondaryApplication = secondaryBody.data?.application
  if (!secondaryApplication) {
    throw new Error("the secondary seeded application came back empty")
  }
  if (secondaryApplication.appTypeId !== appTypeId) {
    const classified = await request.patch(baUrl(`/${secondary.applicationId}`), {
      data: {
        label: secondaryApplication.label,
        description: secondaryApplication.description,
        icon: secondaryApplication.icon,
        appTypeId,
      },
    })
    await expectOk(classified, "classify the secondary seeded application")
  }
  const secondaryPublished = (secondaryBody.data?.versions ?? [])
    .filter((version) => version.status === "published")
    .sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0))[0]
  const secondaryActive = (listedAssignments.data?.assignments ?? []).some(
    (assignment) =>
      assignment.status === "active" &&
      assignment.applicationId === secondary.applicationId
  )
  if (!secondaryActive && secondaryPublished) {
    const assigned = await request.put(
      api(
        `/platform-organizations/${organizationId}/business-applications/${secondary.applicationId}`
      ),
      { data: { versionId: secondaryPublished.id } }
    )
    await expectOk(assigned, "assign the secondary seeded application")
  }
  return { organizationId }
}
