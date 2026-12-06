import type {
  APIRequestContext,
  Locator,
  Page,
  TestInfo,
} from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId, type Account } from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { enableHrModulesForE2E } from "../support/hr-modules.ts"
import { seedAdjustmentWithDifference } from "../support/inventory-adjustment.ts"

/**
 * Hover evidence for the primary button treatment (#731).
 *
 * The owner approves the before/after images before that PR merges, so this spec produces them from
 * a real browser in CI rather than from someone's desktop. It covers every context the owner named
 * as required evidence: the auth screens, organization create, user settings, a dialog footer
 * (Party create), an inline primary action (attendance clock in) and a page-level CTA. Each context
 * is captured resting and hovered, in English and Arabic (RTL), light and dark, at desktop and phone
 * width.
 *
 * It asserts the hover actually applied (the computed background changes) instead of trusting that
 * hovering did something, and it records the two colours next to the images so a reviewer can check
 * the pair without sampling pixels by eye.
 *
 * The inventory adjustment confirmation is the seventh context: the fixture seeds a unit, a
 * warehouse with a stockable bin and an item with stock, then a draft adjustment that counts less
 * than is on hand, so the confirmation has a real difference to post. Its action is the primary
 * Confirm button on the adjustment details page.
 */
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
const BOOT = { timeout: 30_000 }

const variants = [
  { name: "en-light-desktop", locale: "en", theme: "light", viewport: desktop },
  { name: "en-dark-desktop", locale: "en", theme: "dark", viewport: desktop },
  { name: "ar-light-desktop", locale: "ar", theme: "light", viewport: desktop },
  { name: "ar-dark-desktop", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-light-mobile", locale: "en", theme: "light", viewport: mobile },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
  { name: "ar-dark-mobile", locale: "ar", theme: "dark", viewport: mobile },
] as const

const locale = (
  name: "attendance" | "organization" | "party" | "user",
  v: (typeof variants)[number]
) => (v.locale === "ar" ? copyLocale(name, "ar") : copy(name))

async function attach(
  page: Page,
  testInfo: TestInfo,
  name: string,
  clip?: { x: number; y: number; width: number; height: number }
) {
  await testInfo.attach(name, {
    body: await page.screenshot({ animations: "disabled", clip }),
    contentType: "image/png",
  })
}

const background = (locator: Locator) =>
  locator.evaluate((el) => getComputedStyle(el).backgroundColor)

/**
 * Captures one primary action resting and hovered, clipped around the button, and fails when the
 * hover did not change the background (a screenshot of a hover that never applied is worthless).
 */
async function capturePair(
  page: Page,
  testInfo: TestInfo,
  name: string,
  button: Locator
) {
  await expect(button).toBeVisible(BOOT)
  await expect(button).toBeEnabled()
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  expect(box, `${name}: the primary button has a box`).not.toBeNull()

  // A little air around the button, so the crop shows the surrounding surface the hover sits on.
  const pad = 24
  const clip = {
    x: Math.max(0, box!.x - pad),
    y: Math.max(0, box!.y - pad),
    width: box!.width + pad * 2,
    height: box!.height + pad * 2,
  }

  const resting = await background(button)
  await attach(page, testInfo, `${name}-resting`, clip)

  await button.hover()
  // Let the hover transition settle; the screenshot disables animations, so this only has to
  // outlast the transition, not the paint.
  await page.waitForTimeout(400)
  const hovered = await background(button)

  await attach(page, testInfo, `${name}-hover`, clip)
  await attach(page, testInfo, `${name}-page`)

  testInfo.annotations.push({
    type: "hover-colours",
    description: `${name}: resting ${resting}, hovered ${hovered}`,
  })
  expect(hovered, `hover changes the primary background (${name})`).not.toBe(
    resting
  )
}

// ---------------------------------------------------------------------------
// Auth screens: signed out, so no session token on the page.
// ---------------------------------------------------------------------------

for (const v of variants) {
  const t = locale("user", v)

  test.describe(`primary hover, sign in, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ([l, theme]) => {
          localStorage.setItem("i18nextLng", l!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("sign in submit, resting and hovered", async ({
      page,
      context,
      account,
    }, testInfo) => {
      // registerAccount leaves a session cookie on the context, and a signed-in visitor is
      // redirected away from the sign-in screen. Clear it here, after the fixture has run.
      await context.clearCookies()
      await page.goto("/auth/sign-in")
      await page
        .getByLabel(t("auth.signIn.identifier.label"))
        .fill(account.identifier)
      await page
        .locator('input[autocomplete="current-password"]')
        .fill(account.password)

      await capturePair(
        page,
        testInfo,
        `sign-in-${v.name}`,
        page.getByRole("button", { name: t("auth.signIn.submitLabel") })
      )
    })
  })

  test.describe(`primary hover, sign up, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ([l, theme]) => {
          localStorage.setItem("i18nextLng", l!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("sign up submit, resting and hovered", async ({ page }, testInfo) => {
      await page.goto("/auth/sign-up")
      await page
        .getByLabel(t("auth.signUp.sendOtp.identifier.label"))
        .fill(`e2e-hover-${uniqueId()}@example.com`)

      await capturePair(
        page,
        testInfo,
        `sign-up-${v.name}`,
        page.getByRole("button", { name: t("auth.signUp.sendOtp.submitLabel") })
      )
    })
  })
}

// ---------------------------------------------------------------------------
// Signed-in contexts: organization create, user settings, Party create dialog,
// attendance clock in, and the page-level CTA.
// ---------------------------------------------------------------------------

for (const v of variants) {
  const tOrg = locale("organization", v)
  const tUser = locale("user", v)
  const tParty = locale("party", v)
  const tAttendance = locale("attendance", v)
  const tAdjustment =
    v.locale === "ar"
      ? copyLocale("inventory-adjustment", "ar")
      : copy("inventory-adjustment")

  test.describe(`primary hover, signed-in contexts, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript(
        ([l, theme]) => {
          localStorage.setItem("i18nextLng", l!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("organization create submit, resting and hovered", async ({
      signedInPage: page,
    }, testInfo) => {
      const id = uniqueId()
      await page.goto("/organization/create")
      await page.getByLabel(tOrg("create.name.label")).fill(`E2E Org ${id}`)
      await page.getByLabel(tOrg("create.code.label")).fill(`e2e-${id}`)
      await page.getByLabel(tOrg("create.defaultCurrency.label")).click()
      await page.getByRole("option", { name: /USD/ }).click()
      await page.getByLabel(tOrg("create.timezone.label")).click()
      await page.getByRole("option", { name: /UTC/ }).first().click()
      await page
        .getByLabel(tOrg("create.ownerUsername.label"))
        .fill(`owner-${id}`)

      await capturePair(
        page,
        testInfo,
        `organization-create-${v.name}`,
        page
          .locator("form")
          .getByRole("button", { name: tOrg("create.submitLabel") })
      )
    })

    test("user settings submit, resting and hovered", async ({
      signedInPage: page,
    }, testInfo) => {
      await page.goto("/user/settings")
      await capturePair(
        page,
        testInfo,
        `user-settings-${v.name}`,
        page.getByRole("button", {
          name: tUser("settings.personalInfo.submitLabel"),
        })
      )
    })

    test("party create dialog submit, resting and hovered", async ({
      signedInPage: page,
      request,
      account,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await page.goto(`/organization/${org.id}/customers`)
      await page
        .getByRole("button", { name: tParty("actions.create.CUSTOMER") })
        .first()
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(BOOT)
      // The footer action stays disabled until the form is valid, and a disabled button has no
      // hover to capture.
      await dialog
        .getByLabel(tParty("fields.displayName.label"))
        .fill(`E2E Party ${uniqueId()}`)

      await capturePair(
        page,
        testInfo,
        `party-create-dialog-${v.name}`,
        dialog.getByRole("button", { name: tParty("create.submitLabel") })
      )
    })

    test("attendance clock in, resting and hovered", async ({
      signedInPage: page,
      request,
      account,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await enableHrModulesForE2E(org.id)
      const firstNameEn = `E2E ${uniqueId()}`
      const lastNameEn = "Employee"
      await createEmployee(request, account, org.id, {
        firstNameEn,
        lastNameEn,
        firstNameAr: "موظف",
        lastNameAr: "اختبار",
        hireDate: "2026-01-05",
      })

      await page.goto(`/organization/${org.id}/hr/attendance`)
      await expect(
        page.getByRole("heading", { name: tAttendance("record.list.title") })
      ).toBeVisible(BOOT)

      // The clock-in action needs a chosen employee; the picker is an AsyncCombobox whose popup
      // portals to document.body, so type to filter and click the page-scoped option.
      const picker = page.getByRole("combobox", {
        name: tAttendance("fields.employee.label"),
      })
      await picker.click()
      await picker.fill(firstNameEn)
      await page
        .getByRole("option", { name: `${firstNameEn} ${lastNameEn}` })
        .click()
      await expect(
        page.getByText(tAttendance("today.noOpenRecord"))
      ).toBeVisible(BOOT)

      const todayBoard = page.getByRole("region", {
        name: tAttendance("today.title"),
      })
      await capturePair(
        page,
        testInfo,
        `attendance-clock-in-${v.name}`,
        todayBoard.getByRole("button", { name: tAttendance("actions.clockIn") })
      )
    })

    test("assembly cost type list CTA, resting and hovered", async ({
      signedInPage: page,
      request,
      account,
    }, testInfo) => {
      const t =
        v.locale === "ar"
          ? copyLocale("assembly-cost-type", "ar")
          : copy("assembly-cost-type")
      const org = await createOrganization(request, account)
      await page.goto(`/organization/${org.id}/assembly-cost-types`)
      await expect(
        page.getByRole("heading", { level: 1, name: t("list.title") })
      ).toBeVisible(BOOT)

      await capturePair(
        page,
        testInfo,
        `assembly-cost-type-${v.name}`,
        page
          .getByRole("button", { name: t("actions.create") })
          .filter({ visible: true })
      )
    })

    test("inventory adjustment confirmation, resting and hovered", async ({
      signedInPage: page,
      request,
      account,
    }, testInfo) => {
      // A draft adjustment that counts 45 of an item with 50 on hand, so the confirmation has a
      // real quantity difference to post rather than an empty document.
      const org = await createOrganization(request, account)
      const adjustment = await seedAdjustmentWithDifference(
        request,
        account,
        org.id
      )

      await page.goto(
        `/organization/${org.id}/inventory-adjustments/${adjustment.adjustmentId}`
      )
      // The page heading is the document number, so waiting on it also proves the right
      // adjustment loaded rather than a blank shell.
      await expect(
        page.getByRole("heading", { name: adjustment.adjustmentNumber })
      ).toBeVisible(BOOT)

      await capturePair(
        page,
        testInfo,
        `inventory-adjustment-confirm-${v.name}`,
        page.getByRole("button", {
          name: tAdjustment("actions.confirm"),
          exact: true,
        })
      )
    })
  })
}

// ---------------------------------------------------------------------------
// Attendance fixtures: the employee/shift helpers below are local copies of the
// hr-attendance spec's, per the same rule that spec states (move into
// support/api.ts once a third spec needs them).
// ---------------------------------------------------------------------------

const EMPLOYEE_BASE = (orgId: string) =>
  `/employee/organizations/${orgId}/hr/employees`

interface Envelope<T> {
  success: boolean
  data: T
}

async function apiPost<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<T> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    firstNameEn: string
    lastNameEn: string
    firstNameAr: string
    lastNameAr: string
    hireDate: string
  }
): Promise<{ id: string }> {
  return apiPost<{ id: string }>(
    request,
    EMPLOYEE_BASE(orgId),
    data,
    account.accessToken
  )
}
