import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  createActiveTestTaxCode,
  createItemClassTaxRule,
  createOrganization,
} from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Layout evidence for the tax settings screens (T4, issue #581): English and Arabic (RTL),
 * light and dark, desktop and phone width, for codes, the rates panel, groups, classes, rules,
 * party profiles, policy and the calculation preview. Each case attaches screenshots to the
 * report and fails if the page scrolls sideways or has an axe violation. Screenshots are the
 * evidence a person reads; these assertions only catch gross breakage.
 * Arrange uses TEST fixtures only (TEST-VAT at 1000 bps), never statutory figures.
 */
const desktop = { width: 1280, height: 720 }
const mobile = { width: 390, height: 844 }
const variants = [
  { name: "en-light", locale: "en", theme: "light", viewport: desktop },
  { name: "en-dark", locale: "en", theme: "dark", viewport: desktop },
  { name: "ar-light", locale: "ar", theme: "light", viewport: desktop },
  { name: "ar-dark", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-light-mobile", locale: "en", theme: "light", viewport: mobile },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
  { name: "ar-dark-mobile", locale: "ar", theme: "dark", viewport: mobile },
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

async function attach(page: Page, testInfo: import("@playwright/test").TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  const isMobile = v.name.endsWith("mobile")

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

    test("codes list, form and rates panel", async ({ signedInPage: page, account, request }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      await createActiveTestTaxCode(request, account, org.id, "TEST-VAT", 1000)
      await page.goto(`/organization/${org.id}/tax`)
      const screen = page.getByTestId("tax-page")
      await expect(screen).toBeVisible()
      await expect(page.getByTestId("tax-code-TEST-VAT")).toBeVisible()
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-codes-${v.name}`)

      if (!isMobile) {
        await page.getByRole("button", { name: t("codes.new") }).click()
        const form = page.getByTestId("tax-code-form")
        await expect(form).toBeVisible()
        await expectNoSidewaysScroll(page)
        await attach(page, testInfo, `tax-code-form-${v.name}`)
        await page.getByRole("button", { name: t("common.cancel") }).click()
      }

      await page.getByRole("button", { name: t("codes.rates") }).click()
      const rates = page.getByTestId("rates-TEST-VAT")
      await expect(rates).toBeVisible()
      await expect(rates).toContainText("10.00%")
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-rates-${v.name}`)
    })

    test("groups, classes, rules, party profiles and policy tabs", async ({ signedInPage: page, account, request }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      const code = await createActiveTestTaxCode(request, account, org.id, "TEST-VAT", 1000)
      // #1654: the only active rule names an item class, which no item can
      // carry yet, so the rules tab must say no rule can match a sale.
      await createItemClassTaxRule(request, account, org.id, code.id)
      await page.goto(`/organization/${org.id}/tax`)
      await expect(page.getByTestId("tax-page")).toBeVisible()

      for (const tab of ["groups", "classes", "rules", "profiles", "policy"] as const) {
        await page.getByTestId(`tax-tab-${tab}`).click()
        const panel = page.getByTestId(`tax-${tab}-tab`)
        await expect(panel).toBeVisible()
        if (tab === "rules") {
          const signal = page.getByTestId("tax-rules-no-matchable-rule")
          await expect(signal).toBeVisible()
          await expect(signal).toHaveText(t("rules.noMatchableRule"))
        }
        await expectNoSidewaysScroll(page)
        await attach(page, testInfo, `tax-${tab}-${v.name}`)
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
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-calculate-${v.name}`)
    })
  })
}
