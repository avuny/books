import AxeBuilder from "@axe-core/playwright"
import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedConfirmedOrder } from "../support/sales.ts"
import { copy, copyLocale } from "../support/copy.ts"

/**
 * D-3: one draft invoice that bills lines from two posted deliveries of the same order. Real browser,
 * real API, real database. Screenshots of the picker are attached for review in English and Arabic
 * (RTL), light and dark, desktop and phone width.
 */
const desktop = { width: 1280, height: 800 }
const mobile = { width: 390, height: 844 }
const BOOT = { timeout: 30_000 }

const variants = [
  { name: "en-light", locale: "en", theme: "light", viewport: desktop },
  { name: "ar-dark", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
] as const

// Dark brand primary on text links is a known app-wide finding, excluded like in the other specs.
const darkExcludes = [".text-primary"]

async function dialogClean(page: Page, theme: string) {
  const builder = new AxeBuilder({ page })
    .include('[role="dialog"]')
    .withTags(["wcag2a", "wcag2aa"])
  if (theme === "dark") for (const s of darkExcludes) builder.exclude(s)
  const axe = await builder.analyze()
  expect(
    axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))
  ).toEqual([])
}

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  const ti =
    v.locale === "ar"
      ? copyLocale("sales-invoice", "ar")
      : copy("sales-invoice")

  test.describe(`invoice several deliveries, ${v.name}`, () => {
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

    test("bill one line from each of two deliveries on one draft invoice", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      test.setTimeout(150_000)
      const org = await createOrganization(request, account)
      const seed = await seedConfirmedOrder(request, account, org.id)
      const today = new Date().toISOString().slice(0, 10)
      const deliver = async (quantity: string) => {
        const d = await call<{ id: string; number: string }>(
          request,
          account,
          "POST",
          `/salesDelivery${seed.org}/sales-orders/${seed.orderId}/deliveries`,
          {
            deliveryDate: today,
            lines: [{ salesOrderLineId: seed.orderLineId, quantity }],
          }
        )
        await call<unknown>(
          request,
          account,
          "POST",
          `/salesDelivery${seed.org}/sales-deliveries/${d.id}/post`
        )
        return d
      }
      const first = await deliver("2")
      const second = await deliver("3")

      await page.goto(`/organization/${org.id}/sales-orders/${seed.orderId}`)
      const open = page.getByRole("button", { name: ti("ui.fromOrder.open") })
      await expect(open).toBeVisible(BOOT)
      await open.click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible()
      // Both deliveries are listed, each line starting at what is left to bill.
      await expect(
        dialog.getByRole("region", { name: first.number })
      ).toBeVisible()
      await expect(
        dialog.getByRole("region", { name: second.number })
      ).toBeVisible()
      const firstBox = dialog.getByRole("textbox", {
        name: new RegExp(first.number),
      })
      const secondBox = dialog.getByRole("textbox", {
        name: new RegExp(second.number),
      })
      await expect(firstBox).toHaveValue("2")
      await expect(secondBox).toHaveValue("3")

      // More than is left to bill is refused in the dialog and nothing is created.
      await secondBox.fill("9")
      await dialog
        .getByRole("button", { name: ti("ui.fromDelivery.create") })
        .click()
      await expect(dialog.getByRole("alert")).toHaveText(
        ti("ui.fromOrder.error.tooMuch")
      )
      await expect(dialog).toBeVisible()

      await secondBox.fill("1")
      // Park the pointer away from the dialog first: the click above leaves it hovering "Create draft",
      // whose hover style is `bg-primary/80`, and axe then measures that blended hover colour instead
      // of the resting one. The scan is meant to judge the resting UI.
      await page.mouse.move(0, 0)
      await dialogClean(page, v.theme)
      await attach(page, testInfo, `picker-${v.name}`)
      await dialog
        .getByRole("button", { name: ti("ui.fromDelivery.create") })
        .click()

      // One draft invoice with one line from each delivery.
      await expect(page).toHaveURL(/sales-invoices\/[0-9a-f-]{36}/, BOOT)
      await expect(
        page.getByRole("row", { name: new RegExp(first.number) })
      ).toContainText("2")
      await expect(
        page.getByRole("row", { name: new RegExp(second.number) })
      ).toContainText("1")
      await attach(page, testInfo, `invoice-${v.name}`)
    })
  })
}
