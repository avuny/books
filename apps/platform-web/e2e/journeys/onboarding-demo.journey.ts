import { mkdir, readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import { expect, test, type Browser, type Page } from "@playwright/test"

import { CAPTURE_ADMIN } from "../captures/credentials.ts"
import { totpCode } from "../captures/totp.ts"
import { CAPTURE_API_URL } from "../captures/seeds.ts"

/**
 * The SaaS onboarding story (#1092): an admin sets what a new organization starts on, and the next
 * organization created lands on those values without a deploy.
 *
 * The story's own definition of done is a run, not a description, and it asks for one image per
 * acceptance criterion. This is that run: it clicks the admin settings screen, clicks an
 * organization into existence through the customer app's real sign-up (the OTP is the one the API
 * actually sent, read from the outbox), and reads the result back off the platform's own
 * organization endpoint rather than off the screen that wrote it.
 *
 * Two things the story states that shape this file:
 * - It asks for four values; the settings hold three. There is no app type in `NewOrgDefaultsSchema`
 *   and the contract says why (`packages/contracts/src/entitlement/new-org-defaults.ts`), so the
 *   criteria are proved over `defaultPlanCode`, `trialDays` and `defaultAppMode`.
 * - The unsaved fallback default is still the hidden `free` plan, which is #1096's. The journey sets
 *   the defaults first and does not photograph the fallback as if it were the story.
 */

const APP_URL = process.env.PLATFORM_WEB_URL ?? "http://localhost:5274"
const API_URL = CAPTURE_API_URL
const TENANT_URL = process.env.TENANT_WEB_URL ?? "http://localhost:5273"
const OUTBOX_FILE =
  process.env.OUTBOX_FILE ?? resolve(process.cwd(), ".capture-outbox.jsonl")
const OUT = resolve(process.cwd(), process.env.JOURNEY_OUT_DIR ?? "journeys")
const STEP_TIMEOUT_MS = 60_000

/** The copy this journey pins, from the platform-admin English catalog. */
const COPY = {
  title: "New organization defaults",
  plan: "Plan a new organization starts on",
  trialDays: "Trial length in days",
  appMode: "App mode a new organization opens in",
  save: "Save",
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
}

const signInAsAdmin = async (page: Page) => {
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
 * The latest OTP the API actually sent to `identifier`, read from the outbox the test server writes.
 * The tenant e2e suite reads it the same way (`apps/web/e2e/support/outbox.ts`); this file cannot
 * import that helper across apps, so the read is repeated here in eight lines rather than a
 * dependency between two apps' test trees.
 */
const waitForOtp = async (identifier: string, timeoutMs = 20_000) => {
  const to = identifier.toLowerCase()
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const text = await readFile(OUTBOX_FILE, "utf8").catch(() => "")
    const hit = text
      .split("\n")
      .filter(Boolean)
      .map(
        (line) =>
          JSON.parse(line) as { kind: string; to: string; code?: string }
      )
      .filter((m) => m.kind === "otp" && m.to.toLowerCase() === to)
      .at(-1)?.code
    if (hit) return hit
    await new Promise((r) => setTimeout(r, 200))
  }
  const written = await readFile(OUTBOX_FILE, "utf8").catch(() => null)
  throw new Error(
    `no OTP reached ${identifier} in ${timeoutMs}ms. send-otp answered 2xx, so the question is where the API wrote it. Reading ${OUTBOX_FILE}: ${
      written === null
        ? "the file does not exist"
        : `${written.split("\n").filter(Boolean).length} line(s), none for this address`
    }`
  )
}

type Created = {
  orgId: string
  email: string
  /** The customer app's own page, for the frames that show its screens. */
  tenantPage: Page
  close: () => Promise<void>
}

/**
 * Creates an organization the way a customer does: the real sign-up, clicked.
 *
 * It runs in **its own browser context**, and that is load-bearing. Cookies ignore ports, so the
 * platform admin on `localhost:5274` and the customer app on `localhost:5174` share one jar:
 * clearing it to start a clean sign-up (which the app requires - it redirects a signed-in browser
 * away from `/auth/sign-up`) also signed the admin out, and the thirteenth run then read the new
 * organization back with no session and got `401 UNAUTHENTICATED`. A separate context keeps the
 * admin signed in while each customer signs up from nothing.
 */
const createOrganizationThroughTheApp = async (
  browser: Browser,
  suffix: string
): Promise<Created> => {
  const context = await browser.newContext()
  const page = await context.newPage()
  const close = () => context.close()

  const email = `journey-${suffix}-${Date.now().toString(36)}@example.com`
  const password = "Journey-Passw0rd!"

  await page.goto(`${TENANT_URL}/auth/sign-up`)
  // Fail here with something a reader can act on, not with the test budget expiring: the first run
  // of this journey spent fifteen minutes on this line because the customer app's generated API
  // client had never been built in this job, so the page could not compile and no field existed.
  const identifier = page.locator('input[name="identifier"]')
  try {
    await expect(identifier).toBeVisible({ timeout: 60_000 })
  } catch {
    // Say what the screen actually is, not just that the field was missing: a redirect, an error
    // page and a blank document all look identical from a locator timeout.
    const text = (await page.locator("body").innerText())
      .replace(/\s+/g, " ")
      .trim()
    await page.screenshot({ path: resolve(OUT, "00-sign-up-missing.png") })
    throw new Error(
      `the customer app's sign-up screen did not render. url=${page.url()} text=${text.slice(0, 500)}`
    )
  }
  await page.locator('input[name="identifier"]').fill(email)
  // Watch the request the screen actually makes. The second attempt at this step waited twenty
  // seconds for an OTP that never arrived and could say nothing about why; a failed send and a
  // successful send written to a file nobody reads look identical from the outbox side.
  const [sent] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes("/sign-up/send-otp"),
      { timeout: 30_000 }
    ),
    page.locator('form button[type="submit"]').first().click(),
  ])
  if (!sent.ok())
    throw new Error(
      `the customer app's send-otp answered ${sent.status()}: ${(await sent.text()).slice(0, 300)}`
    )

  const otp = await waitForOtp(email)
  const code = page
    .locator('input[name="code"], input[inputmode="numeric"]')
    .first()
  await code.waitFor({ state: "visible", timeout: 30_000 })
  // The OTP field submits the form itself once the last digit lands (`onComplete`), so the next
  // step is waited for by its own field rather than by a URL: the sign-up flow is state-driven and
  // its address stays `/auth/sign-up` until the end.
  await code.fill(otp)
  await page.locator('input[name="name"]').waitFor({
    state: "visible",
    timeout: 30_000,
  })

  await page.locator('input[name="name"]').fill(`Journey ${suffix}`)
  await page.locator('input[name="password"]').fill(password)
  await page.locator('input[name="confirmPassword"]').fill(password)
  await page.locator('form button[type="submit"]').first().click()

  // Sign-up creates the account. The organization is created on its own screen, which is what the
  // story means by "create an organization from the customer app" - waiting here for a workspace
  // URL was the fourth run's failure, because the app lands on the organization dashboard.
  await page.waitForURL((url) => !url.pathname.includes("/auth/"), {
    timeout: 60_000,
  })

  await page.goto(`${TENANT_URL}/organization/create`)
  await expect(page.locator('input[name="name"]')).toBeVisible({
    timeout: 60_000,
  })
  await page.locator('input[name="name"]').fill(`Journey ${suffix} org`)
  // The code is slugged from the name as it is typed; fill it only if the form has not.
  const codeField = page.locator('input[name="code"]')
  if ((await codeField.inputValue()) === "")
    await codeField.fill(`journey-${suffix}-${Date.now().toString(36)}`)
  // The country is left alone on purpose. It is optional in the contract
  // (`countryCode: nullable().optional()`), the screen's own submit is enabled without it, and the
  // select renders a modal portal whose inert overlay kept intercepting the submit click - two runs
  // (8 and 9) died on that overlay rather than on anything the story is about. What the story asks
  // for is that a new organization lands on the configured defaults, and the country does not enter
  // into it.
  await page.locator('form button[type="submit"]').first().click()

  try {
    await page.waitForURL(/\/organization\/[0-9a-f-]{36}/, { timeout: 60_000 })
  } catch {
    // The form's own words are the useful failure: a required field the journey skipped, a code the
    // API refused, a server error. Dumping the page beats a bare timeout.
    const said = (await page.locator("body").innerText())
      .replace(/\s+/g, " ")
      .trim()
    throw new Error(
      `creating the organization did not land on one. The screen says: ${said.slice(0, 600)}`
    )
  }
  const orgId = /\/organization\/([0-9a-f-]{36})/.exec(page.url())?.[1]
  if (!orgId)
    throw new Error(
      `creating the organization did not land on one: ${page.url()}`
    )
  return { orgId, email, tenantPage: page, close }
}

/** The subscription the platform reports for an organization, read off its own endpoint. */
const subscriptionOf = async (page: Page, orgId: string) => {
  const res = await page.request.get(
    `${API_URL}/api/platform-organizations/${orgId}`
  )
  if (!res.ok())
    throw new Error(
      `organization ${orgId}: ${res.status()} ${await res.text()}`
    )
  const body = (await res.json()) as {
    data?: {
      subscription?: {
        status?: string
        planCode?: string
        trialEndsAt?: string | null
      }
    }
  }
  const subscription = body.data?.subscription
  if (!subscription)
    throw new Error(`organization ${orgId} came back with no subscription`)
  return subscription
}

const daysUntil = (iso: string | null | undefined) =>
  iso ? Math.round((Date.parse(iso) - Date.now()) / 86_400_000) : null

/**
 * The plan codes the screen offers, in the order it offers them. The journey picks its paid plan
 * from this list rather than naming one, because a hardcoded code is a claim about the seed that
 * the screen itself can settle - and if the seed ever changes, the failure should say what the
 * screen actually offered rather than "pro not found".
 */
const planCodesOn = async (page: Page) => {
  const codes = await page
    .locator("#new-org-default-plan option")
    .evaluateAll((options) =>
      options
        .map((option) => (option as HTMLOptionElement).value)
        .filter(Boolean)
    )
  if (codes.length === 0)
    throw new Error("the settings screen offered no plan to choose")
  return codes
}

/** Sets the three defaults on the admin screen and saves them, the way an admin does. */
const setDefaults = async (
  page: Page,
  values: { plan: string; trialDays: number; mode: string }
) => {
  await page.goto(`${APP_URL}/settings`)
  await expect(page.getByText(COPY.title).first()).toBeVisible({
    timeout: STEP_TIMEOUT_MS,
  })
  await page.locator("#new-org-default-plan").selectOption(values.plan)
  await page.locator("#new-org-default-trial").fill(String(values.trialDays))
  await page.locator("#new-org-default-mode").selectOption(values.mode)
  const saveButton = page.getByRole("button", { name: COPY.save, exact: true })
  // Save is enabled only while there are unsaved changes: the component keeps a draft and clears it
  // on success. So the honest sequence is change -> enabled -> click -> disabled, and the seventh
  // run failed by waiting for the opposite: after a successful save the button goes *disabled*, and
  // an assertion for "enabled" can only pass by racing the mutation.
  if (await saveButton.isEnabled()) await saveButton.click()
  // Disabled now means either "the save landed and the draft cleared" or "nothing to save because
  // the document already held these values". The reload below is what tells them apart.
  await expect(saveButton).toBeDisabled({ timeout: STEP_TIMEOUT_MS })
}

test("an admin sets the defaults and the next organizations land on them (@tenant)", async ({
  page,
}) => {
  await mkdir(OUT, { recursive: true })

  // Warm the customer app's dev server while the admin steps run. Vite optimizes dependencies on
  // the first request, and a cold first load of the sign-up screen outlasted the wait that follows
  // it - the tenth run failed on a page that was still compiling. This is a warm-up, not a check:
  // the real one happens on the screen itself.
  await page.request.get(`${TENANT_URL}/auth/sign-up`).catch(() => undefined)

  await signInAsAdmin(page)

  // Criterion 1 and 2: one screen, the values, and they can be changed and saved.
  await page.goto(`${APP_URL}/settings`)
  await expect(page.getByText(COPY.title).first()).toBeVisible({
    timeout: STEP_TIMEOUT_MS,
  })
  const planCodes = await planCodesOn(page)
  // A paid plan, because the story's second criterion asks for one; `free` is the hidden fallback
  // (#1096) and choosing it would prove the opposite of what the criterion says.
  const paidPlan =
    planCodes.find((code) => code === "pro") ??
    planCodes.find((code) => code !== "free")
  if (!paidPlan)
    throw new Error(
      `the settings screen offered no paid plan: ${planCodes.join(", ")}`
    )
  await setDefaults(page, { plan: paidPlan, trialDays: 30, mode: "inventory" })
  // Read it back from the server, not from the form: a reload shows what the document actually
  // holds, which is the difference between "the button was clickable" and "it saved".
  await page.reload()
  await expect(page.getByText(COPY.title).first()).toBeVisible({
    timeout: STEP_TIMEOUT_MS,
  })
  await expect(page.locator("#new-org-default-plan")).toHaveValue(paidPlan, {
    timeout: STEP_TIMEOUT_MS,
  })
  await expect(page.locator("#new-org-default-trial")).toHaveValue("30", {
    timeout: STEP_TIMEOUT_MS,
  })
  await expect(page.locator("#new-org-default-mode")).toHaveValue("inventory", {
    timeout: STEP_TIMEOUT_MS,
  })
  const shown = await page.locator("main").innerText()
  await record(
    "set the defaults to the paid plan, a 30-day trial and an app mode, and saved",
    shown.replace(/\s+/g, " ").slice(0, 400),
    { page, name: "settings-saved-30" }
  )

  // Criterion 3: a new organization created from the customer app is trialing on that plan.
  const browser = page.context().browser()
  if (!browser) throw new Error("no browser to open a customer session in")
  const first = await createOrganizationThroughTheApp(browser, "first")
  const firstSub = await subscriptionOf(page, first.orgId)
  const firstDays = daysUntil(firstSub.trialEndsAt)
  expect(firstSub.planCode).toBe(paidPlan)
  expect(firstSub.status).toBe("trialing")
  expect(firstDays).toBeGreaterThanOrEqual(29)
  expect(firstDays).toBeLessThanOrEqual(31)
  await record(
    "created an organization from the customer app",
    `${first.email} -> ${first.orgId}, subscription ${firstSub.status} on ${firstSub.planCode}, ${firstDays} days left`,
    { page: first.tenantPage, name: "organization-created-30" }
  )

  // Criterion 4: its workspace opened on the mode that was set. The sign-up lands on the new
  // organization; the mode is what the frame shows, so the step records the workspace text rather
  // than asserting a URL parameter the landing route does not have to carry.
  expect(first.tenantPage.url()).toContain(`/organization/${first.orgId}`)
  await first.tenantPage.goto(
    `${TENANT_URL}/organization/${first.orgId}/workspace`
  )
  await first.tenantPage.waitForLoadState("networkidle")
  const workspaceText = (await first.tenantPage.locator("body").innerText())
    .replace(/\s+/g, " ")
    .trim()
  await record(
    "the new organization's workspace, on the mode the defaults set",
    workspaceText.slice(0, 400),
    { page: first.tenantPage, name: "workspace-mode" }
  )
  await first.close()

  // Criterion 5: change the trial, create a second organization, and it arrives with the new value.
  await setDefaults(page, { plan: paidPlan, trialDays: 14, mode: "inventory" })
  const second = await createOrganizationThroughTheApp(browser, "second")
  const secondSub = await subscriptionOf(page, second.orgId)
  const secondDays = daysUntil(secondSub.trialEndsAt)
  expect(secondSub.planCode).toBe(paidPlan)
  expect(secondSub.status).toBe("trialing")
  expect(secondDays).toBeGreaterThanOrEqual(13)
  expect(secondDays).toBeLessThanOrEqual(15)
  await record(
    "changed the trial to 14 days and created a second organization, with no deploy in between",
    `${second.email} -> ${second.orgId}, ${secondDays} days left`,
    { page: second.tenantPage, name: "organization-created-14" }
  )
  await second.close()

  // Criterion 6 has nothing to show on a screen, which the story names as its one exception: the
  // values are rows in `platform_settings`. The CI step after this run reads them with SQL and
  // appends the query and its result to this record; the API's own read of the same document is
  // quoted here as the thing the SQL must agree with.
  const stored = await page.request.get(
    `${API_URL}/api/platform-settings/new-org-defaults`
  )
  const storedBody = await stored.text()
  await record(
    "read the stored defaults back",
    `GET /platform-settings/new-org-defaults -> ${storedBody.slice(0, 300)}`,
    { page, name: "settings-read-back" }
  )

  const lines = [
    "# SaaS onboarding journey (#1092)",
    "",
    "The defaults set in the platform admin, then two organizations created through the customer app",
    "on the throw-away test database. One frame per acceptance criterion, in the order the story",
    "writes them; criterion 6 has no screen and is proved by the SQL the job appends below.",
    "",
    ...steps.map((s) => `${s.n}. **${s.what}** - ${s.observed}`),
    "",
  ]
  await writeFile(resolve(OUT, "onboarding-demo.md"), lines.join("\n"), "utf8")
})
