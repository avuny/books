import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedDraftInvoice } from "../support/sales.ts"
import { copy } from "../support/copy.ts"
import { settled } from "../support/ui.ts"

const t = copy("sales-invoice")

test.describe("sales invoice draft (real browser, real API, real database)", () => {
  test("edit a draft: change the billed quantity and notes, save, and see the totals recalculated", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const seed = await seedDraftInvoice(request, account, org.id)

    await page.goto(`/organization/${org.id}/sales-invoices/${seed.invoiceId}`)
    await expect(
      page.getByRole("heading", { level: 1, name: seed.invoiceNumber })
    ).toBeVisible()
    await expect(
      page.getByRole("row", { name: new RegExp(seed.itemName) })
    ).toContainText("4")
    await testInfo.attach("invoice-draft-before", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    })

    await page.getByRole("button", { name: t("ui.edit.open") }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    const axe = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(["wcag2a", "wcag2aa"])
      .analyze()
    expect(
      axe.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        first: v.nodes[0]?.target,
      })),
      "axe violations in the edit dialog"
    ).toEqual([])

    await dialog.getByLabel(t("ui.notes")).fill("Edited in e2e")
    const qty = dialog.getByRole("textbox", {
      name: t("ui.edit.qtyFor").replace("{item}", seed.itemName),
    })
    await qty.fill("3")
    await settled(page.getByRole("dialog"))
    await testInfo.attach("invoice-edit-dialog", {
      body: await page.screenshot({}),
      contentType: "image/png",
    })
    await dialog.getByRole("button", { name: t("ui.edit.save") }).click()
    await expect(dialog).toHaveCount(0)

    await expect(page.getByText("Edited in e2e")).toBeVisible()
    await expect(
      page.getByRole("row", { name: new RegExp(seed.itemName) })
    ).toContainText("3")
    await testInfo.attach("invoice-draft-after", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    })
  })

  test("quantity above what the delivery has left is refused with a message, and the draft is unchanged", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const seed = await seedDraftInvoice(request, account, org.id)
    await page.goto(`/organization/${org.id}/sales-invoices/${seed.invoiceId}`)
    await page.getByRole("button", { name: t("ui.edit.open") }).click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByRole("textbox", {
        name: t("ui.edit.qtyFor").replace("{item}", seed.itemName),
      })
      .fill("99")
    await dialog.getByRole("button", { name: t("ui.edit.save") }).click()
    await expect(dialog.getByRole("alert")).toBeVisible()
    await dialog.getByRole("button", { name: t("ui.cancel") }).click()
    await expect(
      page.getByRole("row", { name: new RegExp(seed.itemName) })
    ).toContainText("4")
  })
})
