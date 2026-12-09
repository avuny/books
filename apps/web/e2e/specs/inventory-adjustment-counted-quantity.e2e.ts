import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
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
 * This drives the real form and then reads the record and the stock back through the API, because
 * the defect was in the payload the form builds: a unit test of the form would not run in CI (#1181).
 */
const t = copy("inventory-adjustment")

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

  // The item the catalog seeds has 50 on hand and is batch tracked, so the line has to name the
  // batch the stock came in on.
  const batches = await call<{ items: { id: string; batchNumber: string }[] }>(
    page.request,
    account,
    "GET",
    `/batch/organizations/${org.id}/batches?itemId=${catalog.itemId}`
  )
  const batch = batches.items[0]
  if (!batch) throw new Error(`the seeded item ${catalog.itemName} has no batch`)

  await page.goto(`/organization/${org.id}/inventory-adjustments`)
  await page.getByRole("button", { name: t("list.newButton") }).click()

  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()

  // A shortage reason: the count is below the system quantity, so the difference is negative and
  // the server requires a DECREASE reason for it.
  await dialog.locator('[id="reasonId"]').click()
  await page.getByRole("option", { name: /shortage/i }).first().click()

  const itemSearch = dialog.getByPlaceholder(t("fields.item.placeholder"))
  await itemSearch.click()
  await itemSearch.fill(catalog.itemName)
  await page.getByRole("option", { name: catalog.itemName }).first().click()

  await dialog.locator('[id="lines.0.batchId"]').click()
  await page.getByRole("option", { name: batch.batchNumber }).first().click()

  // Found by its label, which is the spec's own field name. Before #1190 this input was labelled
  // with the direction ("Decrease (Shortage)") and the number typed was taken off the stock.
  const countedInput = dialog.getByLabel(t("fields.countedQuantity"))
  await expect(countedInput).toBeVisible()
  await countedInput.fill("30")

  await dialog.getByRole("button", { name: t("create.saveDraft") }).click()
  await expect(dialog).toBeHidden()

  const list = await call<{ items: { id: string }[] }>(
    page.request,
    account,
    "GET",
    `${orgPath}/inventory-adjustments?limit=5`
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

  await call(page.request, account, "POST", `${orgPath}/inventory-adjustments/${created.id}/confirm`)

  const query = new URLSearchParams({
    warehouseId: catalog.warehouseId,
    itemId: catalog.itemId,
    locationId: catalog.locationId,
    unitId: catalog.unitId,
    batchId: batch.id,
  })
  const snapshot = await call<StockSnapshot>(
    page.request,
    account,
    "GET",
    `${orgPath}/inventory-adjustments/snapshot?${query.toString()}`
  )
  // What the shelf holds after the adjustment: the count that was typed, not 50 minus 30.
  expect(Number(snapshot.systemQuantitySelectedUnit)).toBe(30)
})
