import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedDraftBill } from "../support/sales.ts"
import { copy } from "../support/copy.ts"
import { settled } from "../support/ui.ts"

const t = copy("vendor-bill")
const label = (key: string, item: string) => t(key).replace("{item}", item)

test.describe("vendor bill draft (real browser, real API, real database)", () => {
  test("edit a draft to match the supplier invoice: number, billed quantity, net amount and tax", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const seed = await seedDraftBill(request, account, org.id)

    await page.goto(`/organization/${org.id}/vendor-bills/${seed.billId}`)
    await expect(
      page.getByRole("heading", { level: 1, name: seed.billNumber })
    ).toBeVisible()
    await testInfo.attach("bill-draft-before", {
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

    await dialog
      .getByRole("textbox", { name: t("ui.invoiceNo") })
      .fill("SUP-2026-77")
    await dialog
      .getByRole("textbox", { name: label("ui.edit.qtyFor", seed.itemName) })
      .fill("8")
    await dialog
      .getByRole("textbox", { name: label("ui.edit.netFor", seed.itemName) })
      .fill("320.00")
    await dialog
      .getByRole("textbox", { name: label("ui.edit.taxFor", seed.itemName) })
      .fill("14")
    await settled(page.getByRole("dialog"))
    await testInfo.attach("bill-edit-dialog", {
      body: await page.screenshot({}),
      contentType: "image/png",
    })
    await dialog.getByRole("button", { name: t("ui.edit.save") }).click()
    await expect(dialog).toHaveCount(0)

    await expect(page.getByText("SUP-2026-77")).toBeVisible()
    // 320.00 net at 14% tax: 44.80 tax, 364.80 total, as the server computed them.
    await expect(page.getByText("364.80").first()).toBeVisible()
    await testInfo.attach("bill-draft-after", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    })
  })

  test("a bad tax rate is caught in the dialog, and a quantity above the receipt is refused by the server", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const seed = await seedDraftBill(request, account, org.id)
    await page.goto(`/organization/${org.id}/vendor-bills/${seed.billId}`)
    await page.getByRole("button", { name: t("ui.edit.open") }).click()
    const dialog = page.getByRole("dialog")

    await dialog
      .getByRole("textbox", { name: label("ui.edit.taxFor", seed.itemName) })
      .fill("150")
    await dialog.getByRole("button", { name: t("ui.edit.save") }).click()
    await expect(dialog.getByRole("alert")).toHaveText(
      t("ui.edit.invalid-rate")
    )

    await dialog
      .getByRole("textbox", { name: label("ui.edit.taxFor", seed.itemName) })
      .fill("0")
    await dialog
      .getByRole("textbox", { name: label("ui.edit.qtyFor", seed.itemName) })
      .fill("99")
    await dialog.getByRole("button", { name: t("ui.edit.save") }).click()
    await expect(dialog.getByRole("alert")).not.toHaveText(
      t("ui.edit.invalid-rate")
    )
    await expect(dialog).toBeVisible()
  })
})
