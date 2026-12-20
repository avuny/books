import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedCatalog } from "../support/sales.ts"
import { copy } from "../support/copy.ts"

const t = copy("pos-sale")

/**
 * A parked quick-sale cart survives a reload (#624 criteria 3 and 4).
 *
 * This is the case the unit tests cannot see, and the one a pre-review read caught: the cart is
 * written to the device by an effect, and an effect that runs before the restore has read the
 * saved cart writes the *initial empty* cart - which clears the saved key. From the outside that
 * looks like a successful restore, because the first reload still finds the cart in memory; the
 * loss shows up on the next reload, or on one that finishes before the location list does.
 *
 * So the assertion is a real browser reload against the real API and database, with the cart read
 * back off the screen. A unit test with a fake storage cannot fail the way this can.
 *
 * Not covered here, stated rather than implied: the deferred-location-response case needs the
 * exact options URL for the location list, and `src/api` is generated and absent in the sandbox
 * this was written in, so routing it would be a guess. That case is pinned as far as it can be by
 * restoreOutcome's three readiness states in the unit tests; its browser half is owed.
 */

async function pickSeedWarehouse(page: Page, seed: { warehouseId: string; locationId: string }) {
  const warehouseOption = page.locator(`option[value="${seed.warehouseId}"]`)
  if (await warehouseOption.waitFor({ state: "attached", timeout: 30_000 }).then(() => true, () => false)) {
    await page.locator("select").filter({ has: warehouseOption }).first().selectOption(seed.warehouseId)
  }
  const binOption = page.locator(`option[value="${seed.locationId}"]`)
  if (await binOption.waitFor({ state: "attached", timeout: 3_000 }).then(() => true, () => false)) {
    const bin = page.locator("select").filter({ has: binOption }).first()
    if ((await bin.inputValue()) !== seed.locationId) await bin.selectOption(seed.locationId)
  }
}

test.describe("quick sale cart survives a reload (#624)", () => {
  test("a cart with a line is still there after a full page reload", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)

    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await pickSeedWarehouse(page, seed)
    const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
    await omni.fill(seed.itemName)
    await page.getByTestId("pos-omni-option").first().click()

    const cart = page.getByTestId("pos-cart")
    await expect(cart).toContainText(seed.itemName)
    await expect(cart.getByRole("textbox", { name: t("ui.qtyColumn") })).toHaveValue("1")

    // The reload is the test. Everything above could pass with nothing written to the device.
    await page.reload()

    await expect(cart).toContainText(seed.itemName, { timeout: 30_000 })
    await expect(cart.getByRole("textbox", { name: t("ui.qtyColumn") })).toHaveValue("1")
    await expect(page.getByTestId("pos-restore-notice")).toContainText(t("ui.cartRestored"))

    // And it survives a second reload, which is the one that exposed the write-before-restore
    // bug: the first can restore from memory even when the saved copy is already gone.
    await page.reload()
    await expect(cart).toContainText(seed.itemName, { timeout: 30_000 })
    await expect(cart.getByRole("textbox", { name: t("ui.qtyColumn") })).toHaveValue("1")
  })

  test("an emptied cart leaves nothing to restore", async ({ signedInPage: page, account, request }) => {
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)

    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await pickSeedWarehouse(page, seed)
    const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
    await omni.fill(seed.itemName)
    await page.getByTestId("pos-omni-option").first().click()

    const cart = page.getByTestId("pos-cart")
    await expect(cart).toContainText(seed.itemName)
    await cart.getByRole("button", { name: t("ui.remove") }).click()
    await expect(cart).not.toContainText(seed.itemName)

    await page.reload()
    // Nothing restored, and no notice claiming something was: an empty cart is not a parked one.
    await expect(page.getByTestId("pos-cart")).toContainText(t("ui.emptyCart"), { timeout: 30_000 })
    await expect(page.getByTestId("pos-restore-notice")).toHaveCount(0)
  })
})
