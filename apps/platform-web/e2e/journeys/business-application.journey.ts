import { mkdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import { expect, test, type Page } from "@playwright/test"

import { CAPTURE_ADMIN } from "../captures/credentials.ts"
import { totpCode } from "../captures/totp.ts"
import { CAPTURE_API_URL } from "../captures/seeds.ts"

/**
 * The Business Application editor journey (#733).
 *
 * Criterion 9 of #733 asks for UI tests over "draft/publish and rollback behavior". The API and
 * service halves are covered in `platform-server` (`platform-business-application.service.int.test.ts`,
 * `version-revert.int.test.ts`); what was missing is anything that runs a browser. This drives the
 * editor the way an admin would: validate the seeded draft, publish it, then revert to the version
 * it just published and look at what the panel says it is building.
 *
 * The composition itself is seeded through the platform API rather than clicked together, because
 * the point of the journey is the draft -> validate -> publish -> revert sequence, not the form
 * widgets. What the browser proves is the part that only exists on the screen: the validation
 * report, the immutable notice, and the draft the revert starts.
 *
 * Every step writes what the screen actually said into `index.md` next to a screenshot, the way
 * `site-publish.journey.ts` does, so the record a reviewer reads is the run rather than a claim.
 */

const APP_URL = process.env.PLATFORM_WEB_URL ?? "http://localhost:5274"
const API_URL = CAPTURE_API_URL
const OUT = resolve(process.cwd(), process.env.JOURNEY_OUT_DIR ?? "journeys")
const STEP_TIMEOUT_MS = 60_000

/** The copy this journey pins, taken from the platform-admin English catalog. */
const COPY = {
  valid: "No problems found. This draft can be published.",
  immutable: "Published versions are immutable. Start a draft to change them.",
  validate: "Validate draft",
  reason: "Reason for publishing",
  publish: "Publish version",
  revertReason: "Why revert (recorded in the audit log)",
  draftNext: "Draft (becomes v1)",
  draftAfterRevert: "Draft (becomes v2)",
  revertTo: "Revert to v1",
} as const

type Step = { n: number; what: string; observed: string }

const steps: Step[] = []
let stepNumber = 0

const record = async (
  what: string,
  observed: string,
  picture?: { page: Page; name: string }
) => {
  stepNumber += 1
  steps.push({ n: stepNumber, what, observed })
  if (picture)
    await picture.page.screenshot({
      path: resolve(
        OUT,
        `${String(stepNumber).padStart(2, "0")}-${picture.name}.png`
      ),
      fullPage: true,
    })
  return stepNumber
}

const signIn = async (page: Page) => {
  await page.goto(`${APP_URL}/sign-in`)
  await page.locator('input[type="email"]').fill(CAPTURE_ADMIN.email)
  await page.locator('input[type="password"]').fill(CAPTURE_ADMIN.password)
  await page.getByRole("button").first().click()

  const codeInput = page
    .locator('input[name="code"], input[inputmode="numeric"]')
    .first()
  await codeInput.waitFor({ state: "visible", timeout: 30_000 })
  await codeInput.fill(totpCode(CAPTURE_ADMIN.totpSecret))
  await page.getByRole("button").first().click()
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), {
    timeout: 30_000,
  })
}

/** Every string in the catalog payload that reads like a catalog module key (`general.items`). */
const moduleKeysIn = (payload: unknown): string[] => {
  const found = new Set<string>()
  const walk = (node: unknown) => {
    if (typeof node === "string") {
      if (/^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/.test(node)) found.add(node)
      return
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item)
      return
    }
    if (node && typeof node === "object") {
      for (const value of Object.values(node as Record<string, unknown>))
        walk(value)
    }
  }
  walk(payload)
  return [...found]
}

const seedApplication = async (page: Page): Promise<string> => {
  const catalog = await page.request.get(
    `${API_URL}/api/platform-business-application-catalog`
  )
  if (!catalog.ok())
    throw new Error(
      `could not read the editor catalog: ${catalog.status()} ${await catalog.text()}`
    )
  const [moduleKey] = moduleKeysIn((await catalog.json()) as { data?: unknown })
  if (!moduleKey)
    throw new Error("the editor catalog carried no module key to assign")

  const key = `journey-ba-${Date.now().toString(36)}`
  const created = await page.request.post(
    `${API_URL}/api/platform-business-applications`,
    {
      data: {
        key,
        label: {
          en: "Journey application",
          ar: "\u062a\u0637\u0628\u064a\u0642",
        },
        description: {
          en: "Journey fixture",
          ar: "\u062a\u062c\u0631\u0628\u0629",
        },
        icon: "layout-grid",
      },
    }
  )
  if (!created.ok())
    throw new Error(
      `could not seed an application: ${created.status()} ${await created.text()}`
    )
  // `platformBaCreate` answers `{ application, draft }`, not the application alone: the draft it
  // opened is part of the response, and reading the wrong level is what made the first run fail.
  const body = (await created.json()) as {
    data?: { application?: { id?: string } }
  }
  const id = body.data?.application?.id
  if (!id) throw new Error("the created application came back without an id")

  const base = `${API_URL}/api/platform-business-applications/${id}`
  const put = async (path: string, data: unknown) => {
    const res = await page.request.put(`${base}${path}`, { data })
    if (!res.ok())
      throw new Error(
        `could not seed ${path}: ${res.status()} ${await res.text()}`
      )
  }

  await put("/draft/modules", { moduleKeys: [moduleKey] })
  await put("/draft/modes/browse", {
    label: { en: "Browse", ar: "\u062a\u0635\u0641\u062d" },
    icon: "layout-grid",
    order: 0,
    layout: "standard",
    isDefault: true,
  })
  await put("/draft/modes/browse/sections/main", {
    label: { en: "Main", ar: "\u0627\u0644\u0631\u0626\u064a\u0633\u064a" },
    icon: "layout-grid",
    order: 0,
  })
  await put(`/draft/modes/browse/sections/main/modules/${moduleKey}`, {
    order: 0,
  })

  return id
}

test("the editor validates, publishes and reverts a draft", async ({
  page,
}) => {
  await mkdir(OUT, { recursive: true })
  await signIn(page)

  const applicationId = await seedApplication(page)
  await page.goto(`${APP_URL}/business-applications/${applicationId}`)

  // The draft the create opened is the version the panel starts on, so the first thing on screen is
  // the draft chip rather than the immutable notice - that notice belongs to a published version
  // and reading it here was my first mistake on this journey.
  await expect(page.getByText(COPY.draftNext)).toBeVisible({
    timeout: STEP_TIMEOUT_MS,
  })
  await record("opened the draft", COPY.draftNext, {
    page,
    name: "editor-draft",
  })

  await page.getByRole("button", { name: COPY.validate, exact: true }).click()
  await expect(page.getByText(COPY.valid)).toBeVisible({
    timeout: STEP_TIMEOUT_MS,
  })
  await record("validated the draft", COPY.valid, {
    page,
    name: "editor-validated",
  })

  await page
    .getByLabel(COPY.reason)
    .fill("Journey publish: the seeded composition is valid")
  await page.getByRole("button", { name: COPY.publish, exact: true }).click()
  await expect(page.getByText(COPY.immutable)).toBeVisible({
    timeout: STEP_TIMEOUT_MS,
  })
  const published = (await page.locator("main").innerText())
    .replace(/\s+/g, " ")
    .trim()
  await record("published the draft", published.slice(0, 400), {
    page,
    name: "editor-published",
  })

  // Rollback: with nothing open, the panel offers a revert to the version just published, and the
  // result is a new draft built from it rather than an edit of the published row. The reason has to
  // be typed before the button enables - it is what the audit row records.
  await page
    .getByLabel(COPY.revertReason)
    .fill("Journey revert: prove the published row is never edited")
  await page.getByRole("button", { name: COPY.revertTo }).click()
  await expect(page.getByText(COPY.draftAfterRevert)).toBeVisible({
    timeout: STEP_TIMEOUT_MS,
  })
  const reverted = (await page.locator("main").innerText())
    .replace(/\s+/g, " ")
    .trim()
  await record("reverted to the published version", reverted.slice(0, 400), {
    page,
    name: "editor-reverted",
  })

  // A file of its own, not `index.md`: both journeys write into the same `JOURNEY_OUT_DIR`, and the
  // publish journey runs after this one, so sharing the name meant the artifact carried one record
  // and the other was overwritten (seen in run 48903093085).
  const lines = [
    "# Business Application editor journey (#733)",
    "",
    "Draft -> validate -> publish -> revert, driven on the throw-away test database.",
    "",
    ...steps.map((s) => `${s.n}. **${s.what}** - ${s.observed}`),
    "",
  ]
  await writeFile(
    resolve(OUT, "business-application.md"),
    lines.join("\n"),
    "utf8"
  )
})
