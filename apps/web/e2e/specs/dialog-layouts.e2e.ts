import AxeBuilder from "@axe-core/playwright"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import {
  seedConfirmedOrder,
  seedDraftBill,
  seedDraftInvoice,
} from "../support/sales.ts"
import { copyLocale } from "../support/copy.ts"
import { settled } from "../support/ui.ts"

/**
 * Layout checks for the draft edit and new-delivery dialogs after their fields got visible labels:
 * a narrow phone width, Arabic (RTL) and dark mode. Each case attaches screenshots to the report and
 * fails if the dialog overflows the viewport, scrolls sideways, hides its Save button, or has an axe
 * violation. Screenshots are the evidence a person reads; these assertions only catch gross breakage.
 */
const variants = [
  {
    name: "narrow",
    locale: "en",
    theme: "light",
    viewport: { width: 390, height: 844 },
  },
  {
    name: "arabic-rtl",
    locale: "ar",
    theme: "light",
    viewport: { width: 1280, height: 720 },
  },
  {
    name: "dark",
    locale: "en",
    theme: "dark",
    viewport: { width: 1280, height: 720 },
  },
] as const

async function expectFits(page: Page, dialog: Locator, footerButton: Locator) {
  const vp = page.viewportSize()!
  const box = (await dialog.boundingBox())!
  expect(box.x, "dialog left edge inside viewport").toBeGreaterThanOrEqual(0)
  expect(
    box.x + box.width,
    "dialog right edge inside viewport"
  ).toBeLessThanOrEqual(vp.width + 0.5)
  const sideways = await dialog.evaluate((el) =>
    Array.from(el.querySelectorAll<HTMLElement>("*")).some(
      (c) =>
        c.scrollWidth > c.clientWidth + 1 &&
        getComputedStyle(c).overflowX === "visible" &&
        c.clientWidth > 0
    )
  )
  expect(sideways, "no child wider than its box").toBe(false)
  await footerButton.scrollIntoViewIfNeeded()
  await expect(footerButton).toBeInViewport()
  const axe = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .withTags(["wcag2a", "wcag2aa"])
    .analyze()
  expect(
    axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))
  ).toEqual([])
}

for (const v of variants) {
  test.describe(`dialog layout, ${v.name}`, () => {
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

    test("vendor bill edit dialog", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("vendor-bill", v.locale)
      const org = await createOrganization(request, account)
      const seed = await seedDraftBill(request, account, org.id)
      await page.goto(`/organization/${org.id}/vendor-bills/${seed.billId}`)
      await page.getByRole("button", { name: t("ui.edit.open") }).click()
      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await settled(dialog)
      await testInfo.attach(`bill-edit-${v.name}`, {
        body: await page.screenshot({}),
        contentType: "image/png",
      })
      await expectFits(
        page,
        dialog,
        dialog.getByRole("button", { name: t("ui.edit.save") })
      )
    })

    test("sales invoice edit dialog", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("sales-invoice", v.locale)
      const org = await createOrganization(request, account)
      const seed = await seedDraftInvoice(request, account, org.id)
      await page.goto(
        `/organization/${org.id}/sales-invoices/${seed.invoiceId}`
      )
      await page.getByRole("button", { name: t("ui.edit.open") }).click()
      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await settled(dialog)
      await testInfo.attach(`invoice-edit-${v.name}`, {
        body: await page.screenshot({}),
        contentType: "image/png",
      })
      await expectFits(
        page,
        dialog,
        dialog.getByRole("button", { name: t("ui.edit.save") })
      )
    })

    test("new delivery dialog", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("sales-delivery", v.locale)
      const org = await createOrganization(request, account)
      const seed = await seedConfirmedOrder(request, account, org.id)
      await page.goto(`/organization/${org.id}/sales-orders/${seed.orderId}`)
      await page.getByRole("button", { name: t("ui.new") }).click()
      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await settled(dialog)
      await testInfo.attach(`delivery-new-${v.name}`, {
        body: await page.screenshot({}),
        contentType: "image/png",
      })
      await expectFits(
        page,
        dialog,
        dialog.getByRole("button", { name: t("ui.create") })
      )
    })
  })
}
