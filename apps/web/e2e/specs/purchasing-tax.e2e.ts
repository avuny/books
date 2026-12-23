import AxeBuilder from "@axe-core/playwright"
import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"
import { seedTaxedPurchase } from "../support/sales.ts"

/**
 * Layout evidence for the purchasing tax adoption (M3 and M4, issue #586): the purchase order details with a tax code
 * per line and the withheld and net due totals, the draft edit form with the tax code select, and the vendor bill
 * details with withheld and net due. English and
 * Arabic (RTL), light and dark, desktop and phone width. Screenshots are attached to the report and are the
 * evidence a person reads; the assertions only catch gross breakage.
 * Arrange uses TEST tax codes only (1000 and 500 bps), never statutory figures.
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

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  test.describe(`purchasing tax, ${v.name}`, () => {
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

    test("confirmed purchase order shows the code per line, withheld and net due", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const seed = await seedTaxedPurchase(request, account, org.id, {
        confirm: true,
      })
      await page.goto(`/organization/${org.id}/purchase-orders/${seed.orderId}`)
      await expect(
        page.getByRole("heading", { level: 1, name: seed.orderNumber })
      ).toBeVisible()
      const taxCells = page.getByTestId("line-tax")
      await expect(taxCells.nth(0)).toContainText(seed.vatCode)
      await expect(taxCells.nth(1)).toContainText(seed.whtCode)
      await expect(page.getByTestId("order-withheld")).toBeVisible()
      await expect(page.getByTestId("order-net-due")).toBeVisible()
      await expectClean(page)
      await taxCells.nth(1).scrollIntoViewIfNeeded()
      await attach(page, testInfo, `po-lines-${v.name}`)
      await page.getByTestId("order-net-due").scrollIntoViewIfNeeded()
      await attach(page, testInfo, `po-totals-${v.name}`)
    })

    test("draft purchase order edit form offers the tax code select", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const seed = await seedTaxedPurchase(request, account, org.id)
      await page.goto(
        `/organization/${org.id}/purchase-orders/edit/${seed.orderId}`
      )
      const select = page.getByTestId("line-tax-code-0")
      await expect(select).toBeVisible()
      await expect(select.locator("option:checked")).toHaveText(seed.vatCode)
      await select.scrollIntoViewIfNeeded()
      // The shared order date input has a nested-interactive axe finding that predates this change.
      await expectClean(page, ["#orderDate"])
      await attach(page, testInfo, `po-form-${v.name}`)
    })

    test("vendor bill from the receipt carries the codes, withheld and net due", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const seed = await seedTaxedPurchase(request, account, org.id, {
        withBill: true,
      })
      await page.goto(`/organization/${org.id}/vendor-bills/${seed.billId}`)
      await expect(
        page.getByRole("heading", { level: 1, name: seed.billNumber })
      ).toBeVisible()
      const taxCells = page.getByTestId("line-tax")
      await expect(taxCells.nth(0)).toContainText(seed.vatCode)
      await expect(taxCells.nth(1)).toContainText(seed.whtCode)
      await expect(
        page.getByText(copyLocale("vendor-bill", v.locale)("ui.netDue"), {
          exact: true,
        })
      ).toBeVisible()
      await expectClean(page)
      await taxCells.nth(1).scrollIntoViewIfNeeded()
      await attach(page, testInfo, `bill-lines-${v.name}`)
      await page
        .getByText(copyLocale("vendor-bill", v.locale)("ui.netDue"), {
          exact: true,
        })
        .scrollIntoViewIfNeeded()
      await attach(page, testInfo, `bill-totals-${v.name}`)
    })
  })
}
