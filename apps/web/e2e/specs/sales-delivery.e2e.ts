import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedConfirmedOrder } from "../support/sales.ts"
import { copy } from "../support/copy.ts"
import { settled } from "../support/ui.ts"

const t = copy("sales-delivery")
const ti = copy("sales-invoice")

test.describe("sales delivery from a sales order (real browser, real API, real database)", () => {
  test("deliver part of an order, post it, then create the draft invoice from the delivery", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const seed = await seedConfirmedOrder(request, account, org.id)
    await page.goto(`/organization/${org.id}/sales-orders/${seed.orderId}`)
    await expect(
      page.getByRole("heading", { level: 2, name: t("ui.title") })
    ).toBeVisible()

    await page.getByRole("button", { name: t("ui.new") }).click()
    const dialog = page.getByRole("dialog")
    const qty = dialog.getByRole("textbox", {
      name: `${t("ui.quantity")} ${seed.itemName}`,
    })
    await expect(qty).toHaveValue("5") // prefilled with what is still open
    await qty.fill("3")
    await settled(page.getByRole("dialog"))
    await testInfo.attach("delivery-create-dialog", {
      body: await page.screenshot({}),
      contentType: "image/png",
    })
    await dialog.getByRole("button", { name: t("ui.create") }).click()
    await expect(dialog).toHaveCount(0)

    const row = page.getByRole("row", {
      name: new RegExp(t("labels.status.DRAFT")),
    })
    await expect(row).toBeVisible()
    await row.getByRole("button", { name: t("ui.post") }).click()
    const posted = page.getByRole("row", {
      name: new RegExp(t("labels.status.POSTED")),
    })
    await expect(posted).toBeVisible()

    await posted
      .getByRole("button", { name: ti("ui.fromDelivery.open") })
      .click()
    await page
      .getByRole("dialog")
      .getByRole("button", { name: ti("ui.fromDelivery.create") })
      .click()
    await expect(page).toHaveURL(/\/sales-invoices\/[0-9a-f-]{36}$/)
    await expect(
      page.getByRole("row", { name: new RegExp(seed.itemName) })
    ).toContainText("3")
    await testInfo.attach("invoice-from-delivery", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    })
  })

  test("more than is open on the order is refused, and a posted delivery can be reversed with a reason", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const seed = await seedConfirmedOrder(request, account, org.id)
    await page.goto(`/organization/${org.id}/sales-orders/${seed.orderId}`)

    await page.getByRole("button", { name: t("ui.new") }).click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByRole("textbox", { name: `${t("ui.quantity")} ${seed.itemName}` })
      .fill("99")
    await dialog.getByRole("button", { name: t("ui.create") }).click()
    await expect(dialog).toBeVisible()
    await expect(
      page.getByRole("row", { name: new RegExp(t("labels.status.DRAFT")) })
    ).toHaveCount(0)

    await dialog
      .getByRole("textbox", { name: `${t("ui.quantity")} ${seed.itemName}` })
      .fill("2")
    await dialog.getByRole("button", { name: t("ui.create") }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole("button", { name: t("ui.post") }).click()
    await page.getByRole("button", { name: t("ui.reverse") }).click()
    const reverse = page.getByRole("dialog")
    await expect(
      reverse.getByRole("button", { name: t("ui.reverse") })
    ).toBeDisabled() // a reason is required
    await reverse
      .getByRole("textbox", { name: t("ui.reason") })
      .fill("Wrong customer")
    await reverse.getByRole("button", { name: t("ui.reverse") }).click()
    await expect(
      page.getByRole("row", { name: new RegExp(t("labels.status.REVERSED")) })
    ).toBeVisible()
  })
})
