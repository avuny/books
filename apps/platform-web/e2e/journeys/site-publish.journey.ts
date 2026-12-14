import { mkdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import { chromium, expect, test, type Page } from "@playwright/test"

import { CAPTURE_ADMIN } from "../captures/credentials.ts"
import { totpCode } from "../captures/totp.ts"
import { CAPTURE_API_URL } from "../captures/seeds.ts"

/**
 * The publish journey (#1147).
 *
 * The issue asked for a run of the publish flow rather than a screenshot of it: the defect was a
 * sentence that named a change which would not happen, and a capture can only show that one screen
 * was rendered in one state. This drives the whole thing on the throw-away test database - publish
 * an unchanged draft, look at what the confirmation says, publish again, look at what the panel
 * reports - and asserts the wording at each step, so the next change that breaks it fails here.
 *
 * Every step writes what the screen actually said into `index.md` next to a screenshot. That file
 * is the journey record a reviewer reads; the assertions are what stop it going stale.
 */

const APP_URL = process.env.PLATFORM_WEB_URL ?? "http://localhost:5274"
const API_URL = CAPTURE_API_URL
const OUT = resolve(process.cwd(), process.env.JOURNEY_OUT_DIR ?? "journeys")
const STEP_TIMEOUT_MS = 60_000

/** The copy this journey exists to pin, taken from the contract's English catalog. */
const COPY = {
  confirmTitle: "Publish this draft?",
  firstPublish: "Nothing is live yet, so this would be the first publish.",
  unchanged:
    "The live content has not changed, so publishing now would change nothing.",
  hashMoves: /The live hash moves from ([0-9a-f]{12}) to ([0-9a-f]{12})\./,
  published: "Published. The landing will pick it up on its next build.",
  nothingToPublish: "Nothing to publish: the live content did not change.",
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
  // The picture is taken here, under the number this step was just given, rather than by a
  // separate call that has to be kept in step with it: a separate call is how the images end up
  // numbered one behind the record (#1275 review).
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

/** The confirmation is a section under its own heading, so it is read whole rather than by line. */
const confirmation = (page: Page) =>
  page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: COPY.confirmTitle, exact: true }),
    })
    .first()

const openConfirmation = async (page: Page) => {
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await confirmation(page).waitFor({
    state: "visible",
    timeout: STEP_TIMEOUT_MS,
  })
  return (await confirmation(page).innerText()).replace(/\s+/g, " ").trim()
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

/**
 * One page, seeded through the API, then given a title of its own so the draft differs from
 * whatever is live. Without the title the first publish would be the only one that changes
 * anything and the unchanged state would be reached by accident rather than on purpose.
 */
const seedPage = async (page: Page): Promise<string> => {
  const listed = await page.request.get(`${API_URL}/api/platform-site/pages`)
  if (!listed.ok())
    throw new Error(
      `could not list site pages: ${listed.status()} ${await listed.text()}`
    )
  const body = (await listed.json()) as { data?: { id: string }[] }
  let pageId = body.data?.[0]?.id

  if (!pageId) {
    const created = await page.request.post(
      `${API_URL}/api/platform-site/pages`,
      {
        data: {
          key: "journey-home",
          slug: {
            en: "home",
            ar: "\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629",
          },
        },
      }
    )
    if (!created.ok())
      throw new Error(
        `could not seed a site page: ${created.status()} ${await created.text()}`
      )
    const createdBody = (await created.json()) as { data?: { id?: string } }
    pageId = createdBody.data?.id
    if (!pageId)
      throw new Error("the created site page came back without an id")
  }

  const titled = await page.request.patch(
    `${API_URL}/api/platform-site/pages/${pageId}`,
    {
      data: {
        seo: {
          title: {
            en: `Avuny journey home ${new Date().toISOString()}`,
            ar: "\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629",
          },
          description: {
            en: "Publish journey",
            ar: "\u0645\u0643\u062a\u0628",
          },
          ogImageUrl: null,
        },
      },
    }
  )
  if (!titled.ok())
    throw new Error(
      `could not give the page a title: ${titled.status()} ${await titled.text()}`
    )
  return pageId
}

test("the publish flow says what it will do, and says nothing changed when nothing did", async () => {
  await mkdir(OUT, { recursive: true })

  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  })
  const page = await context.newPage()

  const apiFailures: string[] = []
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 400)
      apiFailures.push(
        `${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`
      )
  })

  try {
    await signIn(page)
    await record(
      "Signed in as the seeded platform admin, password then second factor, the way an operator does.",
      "signed in"
    )

    const pageId = await seedPage(page)
    await record(
      "Seeded one landing page through the API and gave it a title of its own, so the draft differs from what is live.",
      `page ${pageId}`
    )

    // Step 1: the first confirmation. What it says depends on whether this database already holds a
    // published version, so the assertion is the rule rather than one sentence: it must never name a
    // hash moving to itself, which is the defect this journey exists for.
    await page.goto(`${APP_URL}/site/versions`)
    await page
      .getByRole("button", { name: "Publish", exact: true })
      .waitFor({ timeout: STEP_TIMEOUT_MS })
    let said = await openConfirmation(page)
    await record(
      "Opened the publish panel with a draft that differs from what is live. The confirmation said:",
      said,
      { page, name: "confirm-first-publish" }
    )
    expect(said).toContain(COPY.confirmTitle)
    const moving = COPY.hashMoves.exec(said)
    expect(
      said.includes(COPY.firstPublish) ||
        said.includes(COPY.unchanged) ||
        moving !== null
    ).toBe(true)
    if (moving) expect(moving[1]).not.toBe(moving[2])

    // Step 2: publish it, and read the notice.
    await page.getByRole("button", { name: "Publish now", exact: true }).click()
    await page
      .getByText(COPY.published, { exact: false })
      .first()
      .waitFor({ timeout: STEP_TIMEOUT_MS })
    said = (await page.locator("body").innerText()).replace(/\s+/g, " ")
    await record("Confirmed. The panel reported:", COPY.published, {
      page,
      name: "published",
    })
    expect(said).toContain(COPY.published)

    // Step 3: the state the issue is about. The draft now equals what is live, so the next
    // confirmation must not claim a change, and specifically must not use the moving-hash sentence.
    said = await openConfirmation(page)
    await record(
      "Opened the publish panel again with a draft identical to what is live. The confirmation said:",
      said,
      { page, name: "confirm-unchanged" }
    )
    expect(said).toContain(COPY.unchanged)
    expect(said).not.toMatch(COPY.hashMoves)

    // Step 4: publishing again is harmless, and the panel says it changed nothing.
    await page.getByRole("button", { name: "Publish now", exact: true }).click()
    await page
      .getByText(COPY.nothingToPublish, { exact: false })
      .first()
      .waitFor({ timeout: STEP_TIMEOUT_MS })
    await record(
      "Confirmed again. The panel reported:",
      COPY.nothingToPublish,
      {
        page,
        name: "nothing-to-publish",
      }
    )

    // Step 5: the history is the record an operator reads afterwards, so it has to hold the
    // published row rather than an empty table.
    const rows = page.locator("table tbody tr")
    await rows.first().waitFor({ state: "attached", timeout: STEP_TIMEOUT_MS })
    const firstRow = (await rows.first().innerText())
      .replace(/\s+/g, " ")
      .trim()
    await record("Read the first row of the publish history:", firstRow, {
      page,
      name: "history",
    })

    expect(apiFailures).toEqual([])
  } finally {
    await writeFile(
      resolve(OUT, "index.md"),
      [
        "# The publish journey, step by step",
        "",
        "Run against the throw-away test database in CI (`playwright.journey.config.ts`), not against a",
        "deployed environment. Each step below is what the screen actually said, read from the rendered",
        "page, and each one is asserted in `site-publish.journey.ts` so it cannot go stale quietly.",
        "",
        ...steps.map((step) => `${step.n}. **${step.what}** ${step.observed}`),
        "",
        apiFailures.length > 0
          ? `API failures seen during the run:\n\n${apiFailures.map((failure) => `- ${failure}`).join("\n")}`
          : "No API call failed during the run.",
        "",
      ].join("\n"),
      "utf8"
    )
    await browser.close()
  }
})
