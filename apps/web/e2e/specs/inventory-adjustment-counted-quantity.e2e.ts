import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { call, seedCatalog } from "../support/sales.ts"

/**
 * The adjustment form takes the counted stock (#1190).
 *
 * The field is defined as the counted quantity in `packages/contracts/src/inventory-adjustment/SPEC.md`
 * ("Counted Quantity | Required numeric input in the selected unit"), the edit form holds the stored
 * count in it, and the server derives `countedQuantityBase - systemQuantityBase` itself. The create
 * form used to read the typed number as a quantity to remove instead, so an operator who counted 70
 * against a stock of 100 posted a count of 30 and removed 70.
 *
 * This drives the real form, saves the draft, then confirms it through the detail screen the way a
 * person does and reads the record and the stock back through the API, because the defect was in
 * the payload the form builds: a unit test of the form would not run in CI (#1181). Confirming
 * through the browser is also the gap #855 records: the confirm button was only ever hovered.
 */
const t = copy("inventory-adjustment")
const itemT = copy("item")

interface AdjustmentDetail {
  id: string
  status: string
  lines: {
    countedQuantity: string
    systemQuantityBase: string
    countedQuantityBase: string
    quantityDeltaBase: string
  }[]
}

interface StockSnapshot {
  systemQuantitySelectedUnit: string
}

test("a typed count is stored as the counted quantity, not as a quantity to remove (#1190)", async ({
  signedInPage: page,
  account,
}) => {
  const org = await createOrganization(page.request, account)
  const catalog = await seedCatalog(page.request, account, org.id)
  const orgPath = `/inventoryAdjustment/organizations/${org.id}`

  // The adjustment form only offers stockable locations, so the 50 on hand has to sit in one of
  // them. `seedCatalog` posts its opening stock to the first location of the warehouse, which is
  // not the stockable bin the picker offers, so this seeds its own item against the bin the form
  // can actually point at, and reads its name back for the picker.
  const locationOptions = await call<{ items: { id: string; name: string }[] }>(
    page.request,
    account,
    "GET",
    `/warehouseLocation/organizations/${org.id}/location-options?warehouseId=${catalog.warehouseId}&stockableOnly=true`
  )
  const bin = locationOptions.items[0]
  if (!bin) throw new Error("the seeded warehouse has no stockable location")

  // The dialog opens on the organization's default warehouse, which is not the one this seed used,
  // so read the seeded warehouse's name to point the form at it.
  const warehouses = await call<{ items: { id: string; name: string }[] }>(
    page.request,
    account,
    "GET",
    `/warehouse/organizations/${org.id}/warehouses`
  )
  const warehouse = warehouses.items.find((w) => w.id === catalog.warehouseId)
  if (!warehouse)
    throw new Error("the seeded warehouse is not in the warehouse list")

  const itemName = `Adjusted widget ${uniqueId()}`
  const item = await call<{ id: string }>(
    page.request,
    account,
    "POST",
    `/item/organizations/${org.id}/items`,
    {
      name: itemName,
      categoryId: catalog.categoryId,
      baseUnitId: catalog.unitId,
      sellingPrice: "100",
      costPrice: "40",
      openingStock: {
        lines: [{ locationId: bin.id, quantity: "50", cost: "40" }],
      },
    }
  )

  // The item API makes every inventory-tracked item batch tracked, so the line has to name the
  // batch the stock came in on or the service refuses the save with BATCH_REQUIRED; the same fact
  // is written down in `e2e/support/inventory-adjustment.ts`.
  const batches = await call<{ items: { id: string; batchNumber: string }[] }>(
    page.request,
    account,
    "GET",
    `/batch/organizations/${org.id}/batches?itemId=${item.id}`
  )
  const snapshotQuery = (batchId: string) =>
    new URLSearchParams({
      warehouseId: catalog.warehouseId,
      itemId: item.id,
      locationId: bin.id,
      unitId: catalog.unitId,
      batchId,
    }).toString()
  // Ask the snapshot which batch holds the 50 rather than taking the first from the list: a line
  // on an empty batch has a system quantity of 0 and no shortage to post.
  let batch: { id: string; batchNumber: string } | undefined
  for (const candidate of batches.items) {
    const held = await call<StockSnapshot>(
      page.request,
      account,
      "GET",
      `${orgPath}/inventory-adjustments/snapshot?${snapshotQuery(candidate.id)}`
    )
    if (Number(held.systemQuantitySelectedUnit) > 0) {
      batch = candidate
      break
    }
  }
  if (!batch) throw new Error(`no batch of ${itemName} holds stock`)

  await page.goto(`/organization/${org.id}/inventory-adjustments`)
  await page.getByRole("button", { name: t("list.newButton") }).click()

  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()

  // The form opens on a shortage, which is the case in the issue: a count below the system
  // quantity. Clicking it anyway keeps the reason list and the direction in step.
  await dialog
    .getByRole("button", { name: t("labels.direction.DECREASE") })
    .click()

  // The warehouse first: the location list and the stock snapshot both follow from it.
  const warehouseSelect = dialog.locator('[id="warehouseId"]')
  await expect(warehouseSelect).toBeVisible()
  await warehouseSelect.click()
  await page.getByRole("option", { name: warehouse.name }).first().click()

  const itemSearch = dialog.getByRole("combobox", { name: t("fields.item") })
  await itemSearch.click()
  await itemSearch.fill(itemName)
  // The option list portals to the document body, so it is not inside the dialog element.
  await page.getByRole("option", { name: itemName }).first().click()

  // Name the bin explicitly instead of trusting the form's default: the picker lists stockable
  // locations and the default is whichever comes first, which is not necessarily the one holding
  // the stock. Its rendered name is the location's own name.
  const locationSelect = dialog.locator('[id="lines.0.locationId"]')
  await expect(locationSelect).toBeVisible()
  await locationSelect.click()
  // Exact: the option's accessible name is the location's own name as the options endpoint
  // returns it, so an exact match here proves the picker and the API agree on that name.
  await page
    .getByRole("option", { name: bin.name, exact: true })
    .first()
    .click()

  // The batch field only exists once the item's details say it is batch tracked, so it appears
  // after the item is chosen rather than with the empty row.
  const batchSelect = dialog.locator('[id="lines.0.batchId"]')
  await expect(batchSelect).toBeVisible()
  await batchSelect.click()
  await page.getByRole("option", { name: batch.batchNumber }).first().click()

  // Selecting the item appends a blank second row, so two inputs carry the label. Take the first
  // row by its field name and assert the label beside it, rather than matching on the label alone
  // and picking the first of two. Before #1190 this input was labelled with the direction
  // ("Decrease (Shortage)") and the number typed was taken off the stock.
  const countedInput = dialog.locator('[id="lines.0.countedQuantity"]')
  await expect(
    dialog.locator('label[for="lines.0.countedQuantity"]')
  ).toHaveText(t("fields.countedQuantity"))
  await expect(countedInput).toBeVisible()
  await expect(countedInput).toBeEnabled()
  await countedInput.fill("30")

  // The row footer loads the system quantity for the item, location, unit and batch once they are
  // all set, and it reads the difference as the count minus that quantity. Waiting for it means the
  // line is complete before the save, and a wrong dimension fails here with the numbers in view.
  await expect
    .poll(async () => dialog.innerText(), { timeout: 15_000 })
    .toContain("-20.0000")

  await dialog.getByRole("button", { name: t("create.saveDraft") }).click()
  try {
    await expect(dialog).toBeHidden()
  } catch {
    // Say what the form said, so a red run is a message rather than a screenshot to go and find.
    throw new Error(
      `the draft did not save. The form still shows:\n${await dialog.innerText()}`
    )
  }

  const list = await call<{ items: { id: string }[] }>(
    page.request,
    account,
    "GET",
    `${orgPath}/inventory-adjustments`
  )
  const created = list.items[0]
  if (!created) throw new Error("the saved draft is not in the adjustment list")

  const detail = await call<AdjustmentDetail>(
    page.request,
    account,
    "GET",
    `${orgPath}/inventory-adjustments/${created.id}`
  )
  const line = detail.lines[0]
  if (!line) throw new Error(`adjustment ${created.id} has no lines`)

  // A count of 30 against 50 on hand. Read as a number rather than compared as text, because the
  // stored shape is the database's, not the form's.
  expect(Number(line.countedQuantity)).toBe(30)
  expect(Number(line.countedQuantityBase)).toBe(30)
  expect(Number(line.systemQuantityBase)).toBe(50)
  expect(Number(line.quantityDeltaBase)).toBe(-20)

  // #855: confirm through the browser, not through the API. Until this, the suite hovered the
  // confirm button (#774) and never pressed it, and this spec posted the movement with a request.
  // What a person does: open the draft, press Confirm, answer the dialog, and read the result.
  await page.goto(`/organization/${org.id}/inventory-adjustments/${created.id}`)

  // The action toolbar only renders on a draft, so its Confirm button is the proof that the record
  // is still one. The status badge alone would not do: the progress stepper prints every status
  // label on the same screen.
  const confirmAction = page.getByRole("button", {
    name: t("actions.confirm"),
    exact: true,
  })
  await expect(confirmAction).toBeVisible()
  await confirmAction.click()

  const confirmDialog = page.getByRole("alertdialog")
  await expect(confirmDialog).toBeVisible()
  await confirmDialog
    .getByRole("button", { name: t("actions.confirm"), exact: true })
    .click()
  await expect(confirmDialog).toBeHidden()

  // No longer a draft: the toolbar is gone and the audit line the confirmed record carries is on
  // the screen.
  await expect(confirmAction).toHaveCount(0)
  await expect(
    page.getByText(t("details.confirmedAt"), { exact: true })
  ).toBeVisible()

  // What the shelf holds now, on the screen that shows it to a user: 30, not 50.
  await page.goto(`/organization/${org.id}/items/${item.id}`)
  await page.getByRole("tab", { name: itemT("details.tabs.inventory") }).click()
  const onHand = page
    .locator('[data-slot="card"]', {
      hasText: itemT("details.inventory.onHand"),
    })
    .first()
  await expect(onHand).toContainText("30")

  const snapshot = await call<StockSnapshot>(
    page.request,
    account,
    "GET",
    `${orgPath}/inventory-adjustments/snapshot?${snapshotQuery(batch.id)}`
  )
  // What the shelf holds after the adjustment: the count that was typed, not 50 minus 30.
  expect(Number(snapshot.systemQuantitySelectedUnit)).toBe(30)
})
