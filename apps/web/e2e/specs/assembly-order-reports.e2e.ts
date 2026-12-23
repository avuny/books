import AxeBuilder from "@axe-core/playwright"
import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { postAssemblyOrder, seedAssemblyOrders } from "../support/assembly.ts"
import { copy, copyLocale } from "../support/copy.ts"

/**
 * Layout evidence for the P8 report screens (#651, slice S5): the orders summary, the component
 * usage report, the reconciliation check and one order's cost breakdown. English and Arabic (RTL),
 * light and dark, desktop and phone width. Screenshots are attached to the report and are the
 * evidence a person reads; the assertions only catch gross breakage.
 * One seeded order is posted through the API first so the reports have a POSTED row, real
 * consumption and a cost breakdown to show. Posting needs no chart of accounts as long as the
 * order carries no additional-cost lines, which is why the postable seed has none.
 */
const desktop = { width: 1280, height: 720 }
const mobile = { width: 390, height: 844 }
/** First assertion after a navigation waits for the whole app to boot; on a slow box with a cold
 * vite transform cache that can far exceed the 5s default. */
const BOOT = { timeout: 30_000 }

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

async function expectClean(page: Page, exclude: string[] = []) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  )
  expect(overflow, "page does not scroll sideways").toBeLessThanOrEqual(1)
  const builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"])
  for (const selector of exclude) builder.exclude(selector)
  const axe = await builder.analyze()
  expect(
    axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))
  ).toEqual([])
}

// The brand primary in dark mode fails WCAG AA on text links app-wide; a design-token fix is out
// of scope here, so dark variants exclude it, matching the assembly-order and sales-order-tax
// precedent for pre-existing findings.
const darkExcludes = [".text-primary"]

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  const t =
    v.locale === "ar"
      ? copyLocale("assembly-order", "ar")
      : copy("assembly-order")

  test.describe(`assembly reports, ${v.name}`, () => {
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

    test("summary, usage and reconciliation render from the posted order", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      // Five full-page screenshots, one mutation and several cold app boots do not fit the 30s
      // default on a loaded runner; the flow itself is fine, it just needs the room.
      test.setTimeout(150_000)
      const org = await createOrganization(request, account)
      const seed = await seedAssemblyOrders(request, account, org.id)
      await postAssemblyOrder(request, account, org.id, seed.postableId)

      // The list carries the entry point; the reports page is its own route.
      await page.goto(`/organization/${org.id}/assembly-orders`)
      await expect(
        page.getByRole("link", { name: seed.draftNumber })
      ).toBeVisible(BOOT)
      await page.getByRole("button", { name: t("page.reports") }).click()
      await expect(
        page.getByRole("heading", { level: 1, name: t("reports.title") })
      ).toBeVisible(BOOT)

      // R1: one row per status and warehouse, and the posted order is in there.
      await expect(
        page.getByRole("cell", { name: t("page.posted") }).first()
      ).toBeVisible()
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `reports-summary-${v.name}`)

      // R3: what the posted order consumed, against the BOM plan.
      await page.getByRole("tab", { name: t("reports.tabs.usage") }).click()
      await expect(
        page.getByRole("heading", { level: 2, name: t("reports.usage.title") })
      ).toBeVisible()
      await expect(
        page.getByRole("cell", { name: seed.componentName }).first()
      ).toBeVisible()
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `reports-usage-${v.name}`)

      // I1 to I6: a fresh organization with one posted order has to pass every check.
      await page
        .getByRole("tab", { name: t("reports.tabs.reconciliation") })
        .click()
      await expect(
        page.getByRole("heading", {
          level: 2,
          name: t("reports.reconciliation.title"),
        })
      ).toBeVisible()
      await expect(page.getByText(t("reports.invariant.I1"))).toBeVisible()
      await expect(page.getByText(t("reports.invariant.I6"))).toBeVisible()
      await expect(page.getByText(t("reports.reconciliation.ok"))).toBeVisible()
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `reports-reconciliation-${v.name}`)

      // R5: absorbed versus actual. The seed creates opening stock, and that initializes the
      // organization's chart of accounts with the default mappings, so the absorption account
      // resolves: the report must not claim it is unmapped. The seeded cost types name no expense
      // account, which is what makes the actual side incomplete rather than a genuine zero.
      await page
        .getByRole("tab", { name: t("reports.tabs.absorption") })
        .click()
      await expect(
        page.getByRole("heading", {
          level: 2,
          name: t("reports.absorption.title"),
        })
      ).toBeVisible()
      // Waiting for the incomplete notice first proves the report loaded, so the count below is a
      // real absence rather than a query still in flight.
      await expect(
        page.getByText(t("reports.absorption.actualIncomplete"))
      ).toBeVisible(BOOT)
      await expect(
        page.getByText(t("reports.absorption.unmapped"))
      ).toHaveCount(0)
      await expect(
        page.getByText(t("reports.absorption.accountCheckMatch"))
      ).toBeVisible()
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `reports-absorption-${v.name}`)

      // R2: the cost breakdown of one order, reached from its detail page.
      await page.goto(
        `/organization/${org.id}/assembly-orders/${seed.postableId}`
      )
      await page.getByRole("button", { name: t("reports.cost.title") }).click()
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: `${t("reports.cost.title")} · ${seed.postableNumber}`,
        })
      ).toBeVisible(BOOT)
      await expect(page.getByText(t("reports.cost.materialCost"))).toBeVisible()
      await expect(page.getByText(seed.componentName).first()).toBeVisible()
      // 4 brackets at 1.10 plus 2 hinges at 0.45 is 5.30 for 2 produced units: 2.65 each. The API
      // sends cost per unit as minor units with 6 decimals, so a wrong reading shows 0.00 here.
      // #1521: the app renders the bare symbol in Arabic, not Intl's
      // Latin disambiguator ("US$"), so the expectation does the same.
      const perUnit = new Intl.NumberFormat(v.locale, {
        style: "currency",
        currency: "USD",
      })
        .format(2.65)
        .replace("US$", "$")
      await expect(page.getByText(perUnit)).toBeVisible()
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `cost-breakdown-${v.name}`)
    })
  })
}
