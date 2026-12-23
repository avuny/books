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
 * The third test is the pending case: the location-options response is held for two seconds, so
 * the reload finishes with the list still in flight. That is the state where the old code either
 * decided on an empty list or never decided at all, and it is why readiness is three states rather
 * than one. The route pattern is the real endpoint
 * (`warehouse-location/organizations/{orgId}/location-options`, from location-options.route.ts),
 * so the hold is on the request the screen actually makes.
 */

/**
 * What this browser has parked in the device copy, keyed by member and organization.
 *
 * Read back before every reload, because "the cart is empty after the reload" has two very different
 * causes: the screen never wrote it, or the screen wrote it and then refused to restore it. The first
 * ready-tier run of this spec failed with an empty cart and could not tell them apart from the outside.
 */
async function savedCarts(page: Page): Promise<string> {
  return page.evaluate(() => {
    const rows: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith("avuny:pos-cart:"))
        rows.push(`${key}=${localStorage.getItem(key) ?? ""}`)
    }
    return rows.join("\n")
  })
}

async function pickSeedWarehouse(
  page: Page,
  seed: { warehouseId: string; locationId: string }
) {
  const warehouseOption = page.locator(`option[value="${seed.warehouseId}"]`)
  if (
    await warehouseOption.waitFor({ state: "attached", timeout: 30_000 }).then(
      () => true,
      () => false
    )
  ) {
    await page
      .locator("select")
      .filter({ has: warehouseOption })
      .first()
      .selectOption(seed.warehouseId)
  }
  const binOption = page.locator(`option[value="${seed.locationId}"]`)
  if (
    await binOption.waitFor({ state: "attached", timeout: 3_000 }).then(
      () => true,
      () => false
    )
  ) {
    const bin = page.locator("select").filter({ has: binOption }).first()
    if ((await bin.inputValue()) !== seed.locationId)
      await bin.selectOption(seed.locationId)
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
    await expect(
      cart.getByRole("textbox", { name: t("ui.qtyColumn") })
    ).toHaveValue("1")

    // The write has to land before the reload means anything: an empty cart after a reload is either a
    // lost write or a refused restore, and this names which.
    await expect
      .poll(() => savedCarts(page), { timeout: 15_000 })
      .toContain(seed.itemName)

    // The reload is the test. Everything above could pass with nothing written to the device.
    await page.reload()

    await expect(cart).toContainText(seed.itemName, { timeout: 30_000 })
    await expect(
      cart.getByRole("textbox", { name: t("ui.qtyColumn") })
    ).toHaveValue("1")
    await expect(page.getByTestId("pos-restore-notice")).toContainText(
      t("ui.cartRestored")
    )

    // And it survives a second reload, which is the one that exposed the write-before-restore
    // bug: the first can restore from memory even when the saved copy is already gone.
    await page.reload()
    await expect(cart).toContainText(seed.itemName, { timeout: 30_000 })
    await expect(
      cart.getByRole("textbox", { name: t("ui.qtyColumn") })
    ).toHaveValue("1")
  })

  test("a cart is restored even when the location list is slow to arrive", async ({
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

    await expect
      .poll(() => savedCarts(page), { timeout: 15_000 })
      .toContain(seed.itemName)

    // Hold the location list for two seconds, then let it through. The reload therefore finishes
    // with the list in flight: the screen must wait rather than decide, and must still restore once
    // the answer arrives. A pending list read as empty would drop the cart here.
    await page.route("**/location-options**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_000))
      await route.continue()
    })
    await page.reload()

    await expect(page.getByTestId("pos-cart")).toContainText(seed.itemName, {
      timeout: 30_000,
    })
    await expect(page.getByTestId("pos-restore-notice")).toContainText(
      t("ui.cartRestored")
    )
  })

  test("an emptied cart leaves nothing to restore", async ({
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
    await cart.getByRole("button", { name: t("ui.remove") }).click()
    await expect(cart).not.toContainText(seed.itemName)

    await page.reload()
    // Nothing restored, and no notice claiming something was: an empty cart is not a parked one.
    await expect(page.getByTestId("pos-cart")).toContainText(
      t("ui.emptyCart"),
      { timeout: 30_000 }
    )
    await expect(page.getByTestId("pos-restore-notice")).toHaveCount(0)
  })

  /**
   * #1912: the cart's warehouse is gone.
   *
   * The screen can only ever point at a warehouse the organization still has, so a cart parked in an
   * archived one could never be checked: the restore waited for a warehouse that would never arrive,
   * and the cashier got an empty register with nothing said and the payload left in storage for good.
   * The stored warehouse is rewritten here rather than archiving through the API, because that is
   * exactly what the screen sees afterwards - a name it cannot resolve - and it keeps the test about
   * the restore decision rather than about the archive endpoint.
   */
  test("a cart whose warehouse is gone is dropped with a notice, not left waiting", async ({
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
    await expect
      .poll(() => savedCarts(page), { timeout: 15_000 })
      .toContain(seed.itemName)

    const rewritten = await page.evaluate(() => {
      let changed = 0
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i)
        if (!key || !key.startsWith("avuny:pos-cart:")) continue
        const payload = JSON.parse(localStorage.getItem(key) ?? "{}")
        payload.warehouseId = "00000000-0000-4000-8000-000000000000"
        localStorage.setItem(key, JSON.stringify(payload))
        changed += 1
      }
      return changed
    })
    expect(rewritten).toBe(1)

    await page.reload()

    // Dropped out loud, in the notice the drop path already uses for a location that is gone...
    await expect(page.getByTestId("pos-restore-notice")).toContainText(
      t("ui.cartRestoreDropped"),
      { timeout: 30_000 }
    )
    await expect(cart).toContainText(t("ui.emptyCart"))
    // ...and the payload is cleared, so the same dead cart is not met again on the next load.
    await expect.poll(() => savedCarts(page), { timeout: 15_000 }).toBe("")
  })

  /**
   * #624 criterion 4's navigation half. The tests above reload, which is the *restart* state; this one
   * leaves the sale screen and comes back inside the running app, which is the state a cashier is
   * actually in all day. The two are not the same claim: a reload re-mounts from scratch, while a
   * client-side transition re-mounts the route against a live router and whatever the shell kept.
   */
  test("a parked cart survives leaving the sale screen and coming back, with no reload (#624 criterion 4)", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)

    // Start on the sale history screen: the way into a new sale is a button, not a URL, and a click is
    // what makes the transition below a client-side one.
    await page.goto(`/organization/${org.id}/pos-sales`)

    // A marker that only survives a transition inside the running app. A full page load clears it, and
    // this test would then be the reload test under another name - which is exactly the substitution
    // it exists to rule out.
    await page.evaluate(() => {
      ;(window as unknown as { __posNavMarker?: string }).__posNavMarker =
        "kept"
    })

    await page.getByRole("button", { name: t("ui.newSale") }).click()
    await expect(page).toHaveURL(/\/pos-sales\/new/)

    await pickSeedWarehouse(page, seed)
    const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
    await omni.fill(seed.itemName)
    await page.getByTestId("pos-omni-option").first().click()

    const cart = page.getByTestId("pos-cart")
    await expect(cart).toContainText(seed.itemName)
    await expect
      .poll(() => savedCarts(page), { timeout: 15_000 })
      .toContain(seed.itemName)

    // Leave the way a cashier does, and come back the same way: history out, the button back in.
    await page.goBack()
    await expect(page).toHaveURL(/\/pos-sales(\/)?$/)
    await page.getByRole("button", { name: t("ui.newSale") }).click()
    await expect(page).toHaveURL(/\/pos-sales\/new/)

    // The transition stayed in the app, so what follows is navigation and not a reload.
    expect(
      await page.evaluate(
        () => (window as unknown as { __posNavMarker?: string }).__posNavMarker
      )
    ).toBe("kept")

    await expect(cart).toContainText(seed.itemName, { timeout: 30_000 })
    await expect(page.getByTestId("pos-restore-notice")).toContainText(
      t("ui.cartRestored")
    )
  })
})
