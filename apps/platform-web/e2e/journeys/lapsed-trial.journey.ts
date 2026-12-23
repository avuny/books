import { execFileSync } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import {
  expect,
  test,
  type Browser,
  type Page,
  type Response,
} from "@playwright/test"

import { CAPTURE_ADMIN } from "../captures/credentials.ts"
import { totpCode } from "../captures/totp.ts"
import { CAPTURE_API_URL } from "../captures/seeds.ts"

/**
 * Story #1094: a lapsed trial keeps its data readable and refuses writes.
 *
 * The story's definition of done is a run, not a description, and part 4 of the story asks for one
 * image per acceptance criterion, in English and Arabic, light and dark, with two named exceptions:
 * criterion 1 (the sweep leaving an organization `restricted`) is not a screen and is proved by the
 * lifecycle job's own record, and criterion 3 (an export produces a file) is proved by the file.
 *
 * This is that run. It builds from `dev`, creates an organization through the customer app's real
 * sign-up, creates a customer through the form while the trial is still running, and then ends the
 * trial. **Ending the trial is the one step the product has no click for**, so it is done by aging
 * the subscription row in the throw-away CI database, and the sweep that follows is the product's
 * own job, triggered through its own admin route. Nothing here touches a deployed environment; the
 * database is the compose stack this job already resets and seeds.
 *
 * The three product surfaces the criteria name are driven as a customer drives them:
 * - the customer list and the customer's own page (#1087 keeps reads open),
 * - the data-exchange export the list links to (#1087 keeps export open, by business effect),
 * - the "New customer" dialog, which must show the refusal's own message (#1087's one 403 body).
 */

const APP_URL = process.env.PLATFORM_WEB_URL ?? "http://localhost:5274"
const API_URL = CAPTURE_API_URL
const TENANT_URL = process.env.TENANT_WEB_URL ?? "http://localhost:5174"
const OUTBOX_FILE =
  process.env.OUTBOX_FILE ?? resolve(process.cwd(), ".capture-outbox.jsonl")
const OUT = resolve(process.cwd(), process.env.JOURNEY_OUT_DIR ?? "journeys")
const REPO_ROOT = resolve(process.cwd(), "../..")
const STEP_TIMEOUT_MS = 60_000

/** The compose stack the captures job starts for this run; the same one its SQL step queries. */
const COMPOSE = ["compose", "-f", "apps/server/docker-compose.test.yml"]

/**
 * The copy this journey clicks, pinned per language because the same control has two labels. Read
 * from `packages/contracts/src/party/locales` and `.../data-exchange/locales`, not guessed: a
 * changed label should fail this run with the label it expected, not with "element not found".
 */
const COPY = {
  en: {
    newCustomer: "New customer",
    save: "Save",
    exportTitle: "Export data",
    exportDownload: "Export and download",
    // The API's one 403 body, verbatim from apps/server/src/api/intl/locales/entitlement/en.json.
    refusal:
      "This organization's subscription has ended, so it is read-only: you can still view and export your data, but creating or changing records is refused. Renewing the subscription restores full access.",
  },
  ar: {
    newCustomer: "عميل جديد",
    save: "حفظ",
    exportTitle: "تصدير البيانات",
    exportDownload: "تصدير وتنزيل",
    // The same body in the server's own Arabic, from .../entitlement/ar.json: the refusal is
    // localized by the API, so the journey reads the words the reader of that language sees.
    refusal:
      "انتهى اشتراك هذه المؤسسة، لذا أصبحت للقراءة فقط: يمكنك الاستمرار في عرض بياناتك وتصديرها، لكن إنشاء السجلات أو تغييرها مرفوض. تجديد الاشتراك يعيد الوصول الكامل.",
  },
} as const

type Lang = keyof typeof COPY
type Theme = "light" | "dark"

const CUSTOMER_NAME = "Before Expiry Co"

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
  // The journey record lives in index.md, which every journey in this job shares: the last one to
  // finish writes it. Logging each step here keeps the observations of a failed run in the job log.
  console.log(`step ${stepNumber}: ${what} -> ${observed}`)
  if (picture)
    await picture.page.screenshot({
      path: resolve(
        OUT,
        `${String(stepNumber).padStart(2, "0")}-${picture.name}.png`
      ),
      fullPage: true,
    })
}

/**
 * Open a customer's own page from the list and give the screen its own time to arrive (#1986).
 *
 * The detail route fetches the party client-side, so reading `body.innerText` the moment
 * `networkidle` settles races the request: the first run of this journey read an almost empty
 * page and blamed the catch-all route, while the page's own "Back to Customers" label was in
 * that same text. Polling for the name until `STEP_TIMEOUT_MS` tells "still loading" apart from
 * "refused", and the shell's mode line answers a separate question: does the sidebar keep its
 * app mode on a detail route.
 */
const openCustomerDetail = async (
  page: Page,
  name: string,
  captureName: string
) => {
  await page.getByText(name, { exact: false }).first().click()
  await page.waitForURL(/\/customers\/[0-9a-f-]{36}/, {
    timeout: STEP_TIMEOUT_MS,
  })
  await page.waitForLoadState("networkidle")

  let bodyText: string
  const deadline = Date.now() + STEP_TIMEOUT_MS
  do {
    bodyText = (await page.locator("body").innerText())
      .replace(/\s+/g, " ")
      .trim()
    if (bodyText.includes(name)) break
    await page.waitForTimeout(500)
  } while (Date.now() < deadline)

  const nameShown = bodyText.includes(name)
  const modeLine = bodyText.includes("Not in an app mode")
    ? "sidebar: Not in an app mode"
    : "sidebar kept its app mode"
  if (!nameShown)
    await page.screenshot({
      path: resolve(OUT, `${captureName}-no-name.png`),
      fullPage: true,
    })
  return { nameShown, modeLine, bodyText }
}

/**
 * Record the member's workspace response as the screens received it (#1986).
 *
 * The sidebar, the switcher and the layout frame all read this one response, so what it still
 * offers after the trial ends decides whether the shell can name an app mode at all. Captured off
 * the page's own request rather than re-requested, so the recorded shape is the one the screens
 * rendered from, and flattened to one line because the manifest is a list of observations.
 */
const captureWorkspaceShape = async (
  page: Page,
  act: () => Promise<unknown>
) => {
  let detach = () => {}
  const seen = new Promise<string>((settle) => {
    const onResponse = async (response: Response) => {
      if (!/\/workspace(\?|$)/.test(response.url())) return
      if (response.status() !== 200) return
      try {
        const body = (await response.json()) as {
          data?: {
            selectedModeId?: string
            fallbackApplied?: boolean
            availableModes?: {
              modeId?: string
              sections?: {
                key?: string
                destinations?: { route?: string; locked?: unknown }[]
              }[]
            }[]
          }
        }
        const data = body.data ?? {}
        const modes = data.availableModes ?? []
        detach()
        settle(
          `selectedModeId=${data.selectedModeId ?? "none"} fallbackApplied=${String(
            data.fallbackApplied
          )} availableModes=${modes.length}` +
            modes
              .map(
                (mode) =>
                  ` | ${mode.modeId}: ` +
                  (mode.sections ?? [])
                    .map(
                      (section) =>
                        `[${section.key}] ` +
                        (section.destinations ?? [])
                          .map((d) => `${d.route}${d.locked ? "(locked)" : ""}`)
                          .join(", ")
                    )
                    .join(" ")
              )
              .join("")
        )
      } catch {
        // A body that is not JSON is not the workspace response this is looking for.
      }
    }
    page.on("response", onResponse)
    detach = () => page.off("response", onResponse)
  })

  await act()
  const shape = await Promise.race([
    seen,
    new Promise<string>((settle) =>
      setTimeout(() => settle("no /workspace response seen within 20s"), 20_000)
    ),
  ])
  detach()
  return shape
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

/** The latest OTP the API actually sent to `identifier`, read from the outbox the server writes. */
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
  throw new Error(`no OTP reached ${identifier} in ${timeoutMs}ms`)
}

type Created = {
  orgId: string
  email: string
  /** The customer app's own page, signed in as the organization's owner. */
  tenantPage: Page
  close: () => Promise<void>
}

/**
 * Creates an organization the way a customer does, in its own browser context: cookies ignore
 * ports, so the admin session on the platform app and the owner's on the customer app share a jar
 * unless they are separated (`onboarding-demo.journey.ts` documents the run that taught this).
 */
const createOrganizationThroughTheApp = async (
  browser: Browser,
  suffix: string
): Promise<Created> => {
  const context = await browser.newContext()
  const page = await context.newPage()
  const close = () => context.close()

  const email = `lapsed-${suffix}-${Date.now().toString(36)}@example.com`
  const password = "Journey-Passw0rd!"

  await page.goto(`${TENANT_URL}/auth/sign-up`)
  const identifier = page.locator('input[name="identifier"]')
  try {
    await expect(identifier).toBeVisible({ timeout: 60_000 })
  } catch {
    const text = (await page.locator("body").innerText())
      .replace(/\s+/g, " ")
      .trim()
    await page.screenshot({ path: resolve(OUT, "00-sign-up-missing.png") })
    throw new Error(
      `the customer app's sign-up screen did not render. url=${page.url()} text=${text.slice(0, 500)}`
    )
  }
  await identifier.fill(email)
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
  await code.fill(otp)
  await page.locator('input[name="name"]').waitFor({
    state: "visible",
    timeout: 30_000,
  })
  await page.locator('input[name="name"]').fill(`Lapsed ${suffix}`)
  await page.locator('input[name="password"]').fill(password)
  await page.locator('input[name="confirmPassword"]').fill(password)
  await page.locator('form button[type="submit"]').first().click()

  await page.waitForURL((url) => !url.pathname.includes("/auth/"), {
    timeout: 60_000,
  })
  await page.goto(`${TENANT_URL}/organization/create`)
  await expect(page.locator('input[name="name"]')).toBeVisible({
    timeout: 60_000,
  })
  await page.locator('input[name="name"]').fill(`Lapsed ${suffix} org`)
  const codeField = page.locator('input[name="code"]')
  if ((await codeField.inputValue()) === "")
    await codeField.fill(`lapsed-${suffix}-${Date.now().toString(36)}`)
  await page.locator('form button[type="submit"]').first().click()

  try {
    await page.waitForURL(/\/organization\/[0-9a-f-]{36}/, { timeout: 60_000 })
  } catch {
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

/** Sets the three new-organization defaults on the admin screen and saves them. */
const setDefaults = async (
  page: Page,
  values: { plan: string; trialDays: number; mode: string }
) => {
  await page.goto(`${APP_URL}/settings`)
  await expect(page.getByText("New organization defaults").first()).toBeVisible(
    {
      timeout: STEP_TIMEOUT_MS,
    }
  )
  await page.locator("#new-org-default-plan").selectOption(values.plan)
  await page.locator("#new-org-default-trial").fill(String(values.trialDays))
  await page.locator("#new-org-default-mode").selectOption(values.mode)
  const saveButton = page.getByRole("button", { name: "Save", exact: true })
  if (await saveButton.isEnabled()) await saveButton.click()
  await expect(saveButton).toBeDisabled({ timeout: STEP_TIMEOUT_MS })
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
      subscription?: { status?: string; planCode?: string }
      accessState?: string
    }
  }
  return body.data ?? {}
}

/**
 * Ends the trial the way time does, in the throw-away CI database only.
 *
 * The product has no screen or route that moves a trial's end date into the past: the admin's
 * extend-trial refuses fewer than one day, and the sweep only picks rows that are already due. A
 * run cannot wait a day, so the row is aged here and **everything that follows is the product's
 * own**: the sweep is its scheduled job, the state it stores is the machine's, and the refusal is
 * the request path's.
 */
const ageTheTrial = (orgId: string) => {
  const sql =
    `update subscriptions set trial_ends_at = now() - interval '1 day' ` +
    `where org_id = '${orgId}' and status = 'trialing' returning status, trial_ends_at`
  const out = execFileSync(
    "docker",
    [
      ...COMPOSE,
      "exec",
      "-T",
      "postgres",
      "psql",
      "-U",
      "postgres",
      "-d",
      "avuny_test",
      "-tA",
      "-F",
      "|",
      "-c",
      sql,
    ],
    { cwd: REPO_ROOT, encoding: "utf8" }
  ).trim()
  if (!out.includes("trialing"))
    throw new Error(
      `aging the trial touched no trialing row for ${orgId}. psql said: ${out || "(nothing)"}`
    )
  return out
}

/** Runs the real lifecycle sweep once, now, through the admin's own run-now route. */
const runTheSweep = async (page: Page) => {
  const res = await page.request.post(
    `${API_URL}/api/platform-jobs/subscription.lifecycle_sweep/run`
  )
  const text = await res.text()
  if (!res.ok())
    throw new Error(`run-now answered ${res.status()}: ${text.slice(0, 500)}`)
  const runs = await page.request.get(
    `${API_URL}/api/platform-jobs/subscription.lifecycle_sweep/runs`
  )
  const runsText = await runs.text()
  return { run: text, runs: runsText }
}

/** Switch the customer app to a language and theme the way a person does: a stored preference. */
const setLanguageAndTheme = async (page: Page, lang: Lang, theme: Theme) => {
  await page.addInitScript(
    ([l, t]) => {
      window.localStorage.setItem("i18nextLng", l)
      window.localStorage.setItem("theme", t)
    },
    [lang, theme] as const
  )
  await page.reload()
  await page.waitForLoadState("networkidle")
  const html = page.locator("html")
  await expect(html).toHaveAttribute("lang", lang, { timeout: STEP_TIMEOUT_MS })
}

/** Opens the New customer dialog, types a name, submits, and returns what the screen says. */
const createCustomer = async (
  page: Page,
  orgId: string,
  lang: Lang,
  name: string
) => {
  await page.goto(`${TENANT_URL}/organization/${orgId}/customers`)
  await page.waitForLoadState("networkidle")
  // The create action in the list header. Looked up by role first, but the first run of this
  // journey timed out on that locator and the log could not say whether the button was missing,
  // renamed or behind a permission, so the page is photographed and quoted before the click.
  const createButton = page
    .getByRole("button", { name: COPY[lang].newCustomer, exact: true })
    .first()
  try {
    await expect(createButton).toBeVisible({ timeout: STEP_TIMEOUT_MS })
  } catch {
    const said = (await page.locator("body").innerText())
      .replace(/\s+/g, " ")
      .trim()
    await page.screenshot({
      path: resolve(OUT, `99-customers-page-${lang}.png`),
    })
    throw new Error(
      `the customer list offered no "${COPY[lang].newCustomer}" button. url=${page.url()} text=${said.slice(0, 600)}`
    )
  }
  await createButton.click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible({ timeout: STEP_TIMEOUT_MS })
  await dialog.locator("#displayName").fill(name)
  await dialog
    .getByRole("button", { name: COPY[lang].save, exact: true })
    .first()
    .click()
  return dialog
}

/** A visible-text assertion that, on failure, says what the page actually shows. */
const expectVisibleText = async (page: Page, text: string, where: string) => {
  try {
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible({
      timeout: STEP_TIMEOUT_MS,
    })
  } catch {
    const said = (await page.locator("body").innerText())
      .replace(/\s+/g, " ")
      .trim()
    await page.screenshot({ path: resolve(OUT, `97-missing-${where}.png`) })
    throw new Error(
      `${where}: "${text}" is not on the page. url=${page.url()} text=${said.slice(0, 700)}`
    )
  }
}

/** Turns a module on from Settings > Modules, the way an owner does, and says so if it cannot. */
const enableModule = async (page: Page, orgId: string, name: string) => {
  await page.goto(`${TENANT_URL}/organization/${orgId}/settings/modules`)
  await page.waitForLoadState("networkidle")
  const toggle = page
    .getByRole("switch", { name: new RegExp(name, "i") })
    .first()
  if ((await toggle.count()) === 0) {
    const said = (await page.locator("body").innerText())
      .replace(/\s+/g, " ")
      .trim()
    await page.screenshot({ path: resolve(OUT, "98-modules-page.png") })
    throw new Error(
      `Settings > Modules offered no "${name}" switch. url=${page.url()} text=${said.slice(0, 600)}`
    )
  }
  if ((await toggle.getAttribute("aria-checked")) !== "true") {
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-checked", "true", {
      timeout: STEP_TIMEOUT_MS,
    })
  }
}

test("a lapsed trial keeps its data readable and refuses writes (@tenant @lapsed)", async ({
  page,
}) => {
  await mkdir(OUT, { recursive: true })
  await page.request.get(`${TENANT_URL}/auth/sign-up`).catch(() => undefined)

  // ── Setup: an organization on a running trial, with one record in it ────────────────────────
  await signInAsAdmin(page)
  // sales, not inventory: the criteria are read off the customer list, and a customers page opened
  // in inventory mode answers "Not in an app mode ... Sales is switched off" (the second run's
  // failure, quoted by the diagnostic below). The mode has to carry the Sales module.
  await setDefaults(page, { plan: "pro", trialDays: 1, mode: "sales" })

  const browser = page.context().browser()
  if (!browser) throw new Error("no browser to open a customer session in")
  const org = await createOrganizationThroughTheApp(browser, "trial")
  const before = await subscriptionOf(page, org.orgId)
  expect(before.subscription?.status).toBe("trialing")

  // **Setup, not a workaround.** A new organization opens with the Sales module switched off (#1080)
  // and the customers page belongs to it: the second and third runs of this journey both landed on
  // "Not in an app mode ... Sales is switched off" instead of a customer list. Turning it on is an
  // owner's own action in the product, done here through the product's own screen before anything
  // the story asks about. What criterion 2 then proves is the part #1973 fixed: when the trial ends,
  // this module stays readable instead of dropping out and taking the customer list with it. Removing
  // this step would not test #1973 - it would fail earlier, on #1080.
  await enableModule(org.tenantPage, org.orgId, "Sales")

  // Criterion 5's "before": a customer created through the form while the trial is still running.
  const created = await createCustomer(
    org.tenantPage,
    org.orgId,
    "en",
    CUSTOMER_NAME
  )
  await created.waitFor({ state: "detached", timeout: STEP_TIMEOUT_MS })
  await org.tenantPage.goto(`${TENANT_URL}/organization/${org.orgId}/customers`)
  await org.tenantPage.waitForLoadState("networkidle")
  await expect(
    org.tenantPage.getByText(CUSTOMER_NAME, { exact: false }).first()
  ).toBeVisible({ timeout: STEP_TIMEOUT_MS })
  await record(
    "before expiry: the customer exists, created through the form while the trial runs",
    `${CUSTOMER_NAME} in the customer list of ${org.orgId}`,
    { page: org.tenantPage, name: "before-expiry-customer" }
  )

  // The observation #1986 needs, taken while the trial is still running: does the customer's own
  // page show its data here, and does the shell keep its app mode on a detail route? Recorded, not
  // asserted, so the run still reaches the post-lapse check and both answers land in one run.
  const detailBefore = await openCustomerDetail(
    org.tenantPage,
    CUSTOMER_NAME,
    "before-expiry-detail"
  )
  await record(
    "before expiry: the customer's own page, opened while the trial runs",
    `${CUSTOMER_NAME} on the detail page: ${
      detailBefore.nameShown ? "shown" : "NOT shown"
    }; ${detailBefore.modeLine}`,
    { page: org.tenantPage, name: "before-expiry-detail" }
  )

  // ── The trial ends: aged in the throw-away database, then swept by the real job ─────────────
  const aged = ageTheTrial(org.orgId)
  const sweep = await runTheSweep(page)
  const after = await subscriptionOf(page, org.orgId)
  expect(after.subscription?.status).not.toBe("trialing")

  // Criterion 1 has no screen: the story names the lifecycle job's own record as its exception.
  await writeFile(
    resolve(OUT, "criterion-1-lifecycle-sweep.txt"),
    [
      "Criterion 1 - the lifecycle job's own record",
      "",
      `organization: ${org.orgId}`,
      `subscription before: ${JSON.stringify(before.subscription)}`,
      `row after aging the trial (throw-away CI database): ${aged}`,
      "",
      "POST /api/platform-jobs/subscription.lifecycle_sweep/run ->",
      sweep.run,
      "",
      "GET /api/platform-jobs/subscription.lifecycle_sweep/runs ->",
      sweep.runs,
      "",
      `subscription after: ${JSON.stringify(after.subscription)}`,
      `access state after: ${after.accessState ?? "(not on this endpoint)"}`,
      "",
    ].join("\n"),
    "utf8"
  )
  await record(
    "the sweep ran and the organization is no longer on a trial",
    `subscription ${JSON.stringify(after.subscription)}`,
    { page, name: "sweep-run-record" }
  )

  // Why the shell falls out of its app modes once the organization is restricted (#1986): the
  // sidebar, the switcher and the frame all read the member's workspace response, so record what
  // that response still offers now. Measured, not guessed, the same way #1973 was.
  const workspaceShape = await captureWorkspaceShape(org.tenantPage, () =>
    org.tenantPage.goto(`${TENANT_URL}/organization/${org.orgId}/customers`)
  )
  await record(
    "after the lapse: what the member's workspace response still offers",
    workspaceShape,
    { page: org.tenantPage, name: "criterion-2-workspace-response" }
  )

  // ── Criteria 2, 3, 4 and 5 on the lapsed organization, in both languages and themes ────────
  const exportFiles: string[] = []

  for (const lang of ["en", "ar"] as const) {
    for (const theme of ["light", "dark"] as const) {
      const customerPage = org.tenantPage
      await setLanguageAndTheme(customerPage, lang, theme)

      // Criterion 2: signing in as the owner, the list and the detail screen still load their data.
      await customerPage.goto(
        `${TENANT_URL}/organization/${org.orgId}/customers`
      )
      await customerPage.waitForLoadState("networkidle")
      await expectVisibleText(
        customerPage,
        CUSTOMER_NAME,
        `criterion-2-list-${lang}-${theme}`
      )
      await record(
        `criterion 2, list still loads (${lang}, ${theme})`,
        `the customer list shows ${CUSTOMER_NAME} after the trial ended`,
        { page: customerPage, name: `criterion-2-list-${lang}-${theme}` }
      )

      const detail = await openCustomerDetail(
        customerPage,
        CUSTOMER_NAME,
        `criterion-2-detail-${lang}-${theme}`
      )
      expect(
        detail.nameShown,
        `criterion 2 detail (${lang}, ${theme}): ${detail.modeLine}; page said: ${detail.bodyText.slice(0, 400)}`
      ).toBe(true)
      await record(
        `criterion 2, detail still loads (${lang}, ${theme})`,
        `the customer's own page shows ${CUSTOMER_NAME}; ${detail.modeLine}`,
        { page: customerPage, name: `criterion-2-detail-${lang}-${theme}` }
      )

      // Criterion 3: the export a customer actually uses produces a file. The named exception is
      // the file itself, so it is saved beside this record and attached to the story.
      await customerPage.goto(
        `${TENANT_URL}/organization/${org.orgId}/data/export?entity=customer`
      )
      await customerPage.waitForLoadState("networkidle")
      await expect(
        customerPage.getByText(COPY[lang].exportTitle).first()
      ).toBeVisible({ timeout: STEP_TIMEOUT_MS })
      await customerPage.locator("#export-entity").selectOption("customer")
      await customerPage.locator("#export-format").selectOption("csv")
      const downloadButton = customerPage.getByRole("button", {
        name: COPY[lang].exportDownload,
        exact: true,
      })
      // A small export is answered at once; the button is disabled until at least one field is
      // picked, so pick the first field when the screen has not pre-picked them.
      if (await downloadButton.isDisabled()) {
        const firstField = customerPage.locator('[id^="f-"]').first()
        if (await firstField.count()) await firstField.click()
      }
      const [download] = await Promise.all([
        customerPage.waitForEvent("download", { timeout: 90_000 }),
        downloadButton.click(),
      ])
      const exportPath = resolve(
        OUT,
        `criterion-3-customers-export-${lang}-${theme}.csv`
      )
      await download.saveAs(exportPath)
      const exported = await readFile(exportPath, "utf8")
      expect(exported).toContain(CUSTOMER_NAME)
      exportFiles.push(exportPath)
      await record(
        `criterion 3, an export still produces a file (${lang}, ${theme})`,
        `${download.suggestedFilename()} -> ${exportPath}, ${exported.split("\n").length} line(s), contains ${CUSTOMER_NAME}`,
        { page: customerPage, name: `criterion-3-export-${lang}-${theme}` }
      )

      // Criterion 4: creating a customer is refused with the message that says why and what
      // restores access - not a generic failure.
      const refused = await createCustomer(
        customerPage,
        org.orgId,
        lang,
        "After Expiry Co"
      )
      // The dialog reads "saving..." the moment the button is clicked and the refusal arrives with
      // the response, so poll for the words instead of reading once and calling a slow refusal a
      // missing one: the first run that reached this line read "saving..." and nothing else.
      let refusalText: string
      const refusalDeadline = Date.now() + STEP_TIMEOUT_MS
      do {
        refusalText = (await refused.innerText()).replace(/\s+/g, " ").trim()
        if (refusalText.includes(COPY[lang].refusal)) break
        await customerPage.waitForTimeout(500)
      } while (Date.now() < refusalDeadline)
      // The words the API sends (#1087's one 403 body), not a translation: this is the message the
      // criterion asks a customer to be able to read.
      expect(refusalText).toContain(COPY[lang].refusal)
      await record(
        `criterion 4, creating a customer is refused with the message (${lang}, ${theme})`,
        refusalText.slice(0, 500),
        { page: customerPage, name: `criterion-4-refusal-${lang}-${theme}` }
      )
      await customerPage.keyboard.press("Escape")

      // Criterion 5: nothing was deleted - the record that existed before the expiry is still there
      // after the refused write.
      await customerPage.goto(
        `${TENANT_URL}/organization/${org.orgId}/customers`
      )
      await customerPage.waitForLoadState("networkidle")
      await expectVisibleText(
        customerPage,
        CUSTOMER_NAME,
        `criterion-5-intact-${lang}-${theme}`
      )
      await expect(
        customerPage.getByText("After Expiry Co", { exact: false })
      ).toHaveCount(0)
      await record(
        `criterion 5, nothing was deleted (${lang}, ${theme})`,
        `${CUSTOMER_NAME} is still listed and the refused record was never created`,
        { page: customerPage, name: `criterion-5-intact-${lang}-${theme}` }
      )
    }
  }

  const lines = [
    "# Lapsed trial journey (#1094)",
    "",
    "One image per acceptance criterion, in the order the story writes them, in English and Arabic,",
    "light and dark. The organization was created through the customer app's real sign-up on the",
    "throw-away test database; its trial was aged to its end in that database and then ended by the",
    "product's own lifecycle sweep, triggered through the admin's run-now route.",
    "",
    "**Named exceptions, per the story:**",
    "- Criterion 1 (the sweep leaves the organization `restricted`) has no screen; its proof is",
    "  `criterion-1-lifecycle-sweep.txt`, the job's own run record.",
    `- Criterion 3 (an export produces a file) is proved by the files themselves: ${exportFiles
      .map((f) => f.split("/").pop())
      .join(", ")}.`,
    "",
    ...steps.map((s) => `${s.n}. **${s.what}** - ${s.observed}`),
    "",
  ]
  await writeFile(resolve(OUT, "lapsed-trial.md"), lines.join("\n"), "utf8")
  await writeFile(
    resolve(OUT, "lapsed-trial-org.json"),
    JSON.stringify({ orgId: org.orgId, email: org.email }, null, 2),
    "utf8"
  )
  await org.close()
})
