import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createActiveTestTaxCode, createOrganization } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Layout checks for the tax settings screens (T4): English, Arabic (RTL) and a narrow phone width.
 * Each case attaches screenshots to the report and fails if the page scrolls sideways or has an axe
 * violation. Screenshots are the evidence a person reads; these assertions only catch gross breakage.
 * Arrange uses TEST fixtures only (TEST-VAT at 1000 bps), never statutory figures.
 */
const variants = [
  {
    name: "english",
    locale: "en",
    theme: "light",
    viewport: { width: 1280, height: 720 },
  },
  {
    name: "arabic-rtl",
    locale: "ar",
    theme: "light",
    viewport: { width: 1280, height: 720 },
  },
  {
    name: "narrow",
    locale: "en",
    theme: "light",
    viewport: { width: 390, height: 844 },
  },
] as const

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow, "page does not scroll sideways").toBeLessThanOrEqual(1)
  const axe = await new AxeBuilder({ page })
    .include('[data-testid="tax-page"]')
    .withTags(["wcag2a", "wcag2aa"])
    .analyze()
  expect(axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))).toEqual([])
}

for (const v of variants) {
  test.describe(`tax settings, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript(
        ([locale, theme]) => {
          localStorage.setItem("i18nextLng", locale!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("codes list and form", async ({ signedInPage: page, account, request }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      await createActiveTestTaxCode(request, account, org.id, "TEST-VAT", 1000)
      await page.goto(`/organization/${org.id}/tax`)
      const screen = page.getByTestId("tax-page")
      await expect(screen).toBeVisible()
      await expect(page.getByTestId("tax-code-TEST-VAT")).toBeVisible()
      await expectNoSidewaysScroll(page)
      await testInfo.attach(`tax-codes-${v.name}`, {
        body: await page.screenshot({ fullPage: true, animations: "disabled" }),
        contentType: "image/png",
      })

      if (v.name !== "narrow") {
        await page.getByRole("button", { name: t("codes.new") }).click()
        const form = page.getByTestId("tax-code-form")
        await expect(form).toBeVisible()
        await testInfo.attach(`tax-code-form-${v.name}`, {
          body: await page.screenshot({ fullPage: true, animations: "disabled" }),
          contentType: "image/png",
        })
        await expectNoSidewaysScroll(page)
      }
    })

    test("calculation preview", async ({ signedInPage: page, account, request }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      await createActiveTestTaxCode(request, account, org.id, "TEST-VAT", 1000)
      await page.goto(`/organization/${org.id}/tax`)
      await page.getByTestId("tax-tab-calculate").click()
      await page.locator('input[type="date"]').fill("2026-06-01")
      await page.getByLabel(t("calculate.amount")).fill("10000")
      await page.getByLabel(t("calculate.taxCode")).selectOption({ label: "TEST-VAT" })
      await page.getByTestId("tax-calculate-run").click()
      const result = page.getByTestId("tax-calculate-result")
      await expect(result).toBeVisible()
      await expect(result).toContainText("1000")
      await testInfo.attach(`tax-calculate-${v.name}`, {
        body: await page.screenshot({ fullPage: true, animations: "disabled" }),
        contentType: "image/png",
      })
      await expectNoSidewaysScroll(page)
    })
  })
}
