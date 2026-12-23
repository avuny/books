import type { APIRequestContext } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId, type Account } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { chooseFile, fill } from "../support/data-import.ts"

const t = copy("data-exchange")

type IdOnly = { id: string }
type Listed<T> = { items?: T[] } | T[]

async function call<T>(
  request: APIRequestContext,
  account: Account,
  method: "GET" | "POST",
  path: string,
  data?: unknown
): Promise<T> {
  const res = await request.fetch(`${API_URL}/api${path}`, {
    method,
    data,
    headers: { authorization: `Bearer ${account.accessToken}` },
  })
  const body = (await res.json()) as { success: boolean; data: T }
  if (!res.ok() || !body.success) {
    throw new Error(
      `${method} ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

// Arrange: a unit, a category, a warehouse with a stockable bin and an item with NO stock yet.
async function seedEmptyItem(
  request: APIRequestContext,
  account: Account,
  orgId: string
) {
  const tag = uniqueId().slice(-6)
  const org = `/organizations/${orgId}`
  const unit = await call<IdOnly>(
    request,
    account,
    "POST",
    `/unit${org}/units`,
    {
      name: `Piece ${tag}`,
      symbol: `pc${tag}`,
      type: "count",
    }
  )
  const category = await call<IdOnly>(
    request,
    account,
    "POST",
    `/itemCategory${org}/item-categories`,
    { name: `Category ${tag}` }
  )
  const warehouse = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouse${org}/warehouses`,
    {
      code: `W${tag}`.toUpperCase(),
      name: `Warehouse ${tag}`,
      createDefaultLocation: true,
    }
  )
  const locations = await call<
    Listed<IdOnly & { warehouseId?: string; isStockable?: boolean }>
  >(request, account, "GET", `/warehouseLocation${org}/locations`)
  const all = Array.isArray(locations) ? locations : (locations.items ?? [])
  const mine = all.filter((l) => l.warehouseId === warehouse.id)
  const location = mine.find((l) => l.isStockable) ?? mine[0]
  if (!location) throw new Error("the warehouse has no default location")
  const item = await call<IdOnly>(
    request,
    account,
    "POST",
    `/item${org}/items`,
    {
      name: `Widget ${tag}`,
      categoryId: category.id,
      baseUnitId: unit.id,
      sellingPrice: "100",
      costPrice: "40",
    }
  )
  return { tag, itemId: item.id, locationId: location.id }
}

// The import history page shows the reconciliation panel for an opening stock job, and the
// Verify now button runs a fresh check there. The run-step auto-verify and a pass are covered in
// data-import-opening-stock; this spec covers the history-page panel and the manual verify.
test.describe("opening stock reconciliation on the history page (real browser, real API, real database)", () => {
  test("the history page shows the stored run and Verify now re-checks it", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // Posting stock and the reconciliation take longer than the default 30 s.
    test.setTimeout(120_000)
    const org = await createOrganization(request, account)
    const seed = await seedEmptyItem(request, account, org.id)
    const csv = [
      "itemId,locationId,batchNumber,quantity,unitCost,asOf",
      `${seed.itemId},${seed.locationId},B-${seed.tag},12,40,2026-01-15`,
    ].join("\n")

    await page.goto(`/organization/${org.id}/data/import`)
    await page
      .getByLabel(t("import.entity"))
      .selectOption({ label: "Opening stock for existing items" })
    await chooseFile(page, "e2e-opening-stock-verify.csv", "text/csv", csv)
    await expect(
      page.getByText(fill(t("import.rowsFound"), { count: 1 }))
    ).toBeVisible()
    await page.getByRole("button", { name: t("import.upload") }).click()
    await expect(
      page.getByText(fill(t("import.rowsStaged"), { count: 1 }))
    ).toBeVisible()

    for (const field of [
      "itemId",
      "locationId",
      "batchNumber",
      "quantity",
      "unitCost",
      "asOf",
    ]) {
      await expect(page.locator(`#map-${field}`)).toHaveValue(field)
    }
    await page.getByRole("button", { name: t("import.mapping.save") }).click()
    await expect(
      page.getByText(fill(t("import.mapping.saved"), { version: 1 }))
    ).toBeVisible()
    await page.getByRole("button", { name: t("import.continue") }).click()

    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 1 }))
    ).toBeVisible()
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 45_000,
    })
    await expect(
      page.getByText(fill(t("import.run.created"), { count: 1 }))
    ).toBeVisible()

    // Wait for the run step's auto-verify to store a run before leaving the page.
    await expect(
      page.getByText(t("import.reconciliation.states.PASSED")).first()
    ).toBeVisible({ timeout: 45_000 })

    // The history page lists the job and shows the stored run in its panel.
    await page.goto(`/organization/${org.id}/data/import/history`)
    await page
      .getByRole("link", { name: t("import.history.view") })
      .first()
      .click()
    await expect(
      page.getByText(t("import.reconciliation.states.PASSED")).first()
    ).toBeVisible({ timeout: 30_000 })

    // Verify now stores a fresh run; the panel shows a pass again, never an error.
    await page
      .getByRole("button", { name: t("import.reconciliation.verify") })
      .click()
    await expect(
      page.getByText(t("import.reconciliation.states.PASSED")).first()
    ).toBeVisible({ timeout: 30_000 })
    // One row, three checks (quantity, value, ledger), all passed, nothing unverified.
    await expect(
      page.getByText(/Passed: 3\. Mismatch: 0\. Not verified: 0\./)
    ).toBeVisible()
  })
})
