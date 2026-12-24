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

// Opening stock for an existing item, then the reconciliation panel that checks the books against
// the file. Synthetic data only: one made-up item, one batch.
test.describe("opening stock import and reconciliation (real browser, real API, real database)", () => {
  test("an opening stock row is imported and the reconciliation panel verifies it as passed", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // Posting stock and the automatic reconciliation take longer than the default 30 s.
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
    await chooseFile(page, "e2e-opening-stock.csv", "text/csv", csv)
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
    // Posting stock can take a moment. On failure, show what the page said instead of a bare timeout.
    await expect(page.getByText(t("import.run.done")))
      .toBeVisible({
        timeout: 45_000,
      })
      .catch(async (e: unknown) => {
        const seen = await page
          .locator("body")
          .innerText()
          .catch(() => "")
        throw new Error(
          `import did not finish. Page text: ${seen.slice(0, 1500)}\n${String(e)}`
        )
      })
    await expect(
      page.getByText(fill(t("import.run.created"), { count: 1 }))
    ).toBeVisible()

    // The panel verifies by itself at job completion and compares quantity, value and ledger entry.
    // Each row is checked on quantity, value and ledger entry, so the passed count is per check,
    // not per row. The test asks for no mismatch and nothing unverified, and at least one pass.
    await expect(
      page.getByText(/Passed: [1-9]\d*\. Mismatch: 0\. Not verified: 0\./)
    )
      .toBeVisible({ timeout: 60_000 })
      .catch(async (e: unknown) => {
        const seen = await page
          .locator("body")
          .innerText()
          .catch(() => "")
        throw new Error(
          `reconciliation did not show a pass. Page text: ${seen.slice(0, 1500)}\n${String(e)}`
        )
      })
    await expect(
      page.getByText(t("import.reconciliation.states.PASSED")).first()
    ).toBeVisible()
  })
})
