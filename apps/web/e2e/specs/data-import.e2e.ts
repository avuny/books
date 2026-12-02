import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

// Fill a "{name}" placeholder the way the app does, so the spec reads the locale file.
const fill = (text: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text)

interface UnitRow {
  name: string
  symbol: string
}

async function listUnits(
  request: import("@playwright/test").APIRequestContext,
  token: string,
  orgId: string
): Promise<UnitRow[]> {
  const res = await request.get(
    `${API_URL}/api/unit/organizations/${orgId}/units?limit=100`,
    { headers: { authorization: `Bearer ${token}` } }
  )
  expect(res.ok()).toBe(true)
  const body = (await res.json()) as {
    data: UnitRow[] | { items: UnitRow[] }
  }
  return Array.isArray(body.data) ? body.data : body.data.items
}

// A full import through the real screens: upload, auto-detected settings, preview, mapping,
// check, run. The file is synthetic (two made-up units), built here, never a customer file.
test.describe("data import workflow (real browser, real API, real database)", () => {
  test("a CSV of units is uploaded, previewed, mapped, checked and imported", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const rows = [
      { name: `E2E Crate ${id}`, symbol: `ec${id}`, type: "count" },
      { name: `E2E Sack ${id}`, symbol: `es${id}`, type: "weight" },
    ]
    const csv = [
      "name,symbol,type",
      ...rows.map((r) => `${r.name},${r.symbol},${r.type}`),
    ].join("\n")

    await page.goto(`/organization/${org.id}/data/import`)

    // Step 1: choose the data type, then the file. The file input stays disabled until a type is set.
    await expect(page.locator("#import-file")).toBeDisabled()
    await page.getByLabel(t("import.entity")).selectOption({ label: "Units" })
    await page.locator("#import-file").setInputFiles({
      name: "e2e-units.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv, "utf8"),
    })

    // Step 2: delimiter and encoding are detected, and the rows are previewed before upload.
    await expect(
      page.getByText(fill(t("import.rowsFound"), { count: rows.length }))
    ).toBeVisible()
    await expect(page.getByLabel(t("import.delimiter"))).toHaveValue(",")
    await expect(page.getByText(rows[0]!.name).first()).toBeVisible()
    await page.getByRole("button", { name: t("import.upload") }).click()

    // Step 3: the server analysis of the staged rows.
    await expect(
      page.getByText(fill(t("import.rowsStaged"), { count: rows.length }))
    ).toBeVisible()
    await page.getByRole("button", { name: t("import.continue") }).click()

    // Step 4: columns are matched by name, so the mapping can be saved as proposed.
    // The suggestion arrives after the step renders, so wait for it before saving.
    for (const field of ["name", "symbol", "type"]) {
      await expect(page.locator(`#map-${field}`)).toHaveValue(field)
    }
    await page.getByRole("button", { name: t("import.mapping.save") }).click()
    await expect(
      page.getByText(fill(t("import.mapping.saved"), { version: 1 }))
    ).toBeVisible()
    await page.getByRole("button", { name: t("import.continue") }).click()

    // Step 5: validation runs by itself, the import needs an explicit acknowledgement.
    await expect(
      page.getByText(fill(t("import.run.valid"), { count: rows.length }))
    ).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.invalid"), { count: 0 }))
    ).toBeVisible()
    const start = page.getByRole("button", { name: t("import.run.start") })
    await expect(start).toBeDisabled()
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await start.click()

    await expect(page.getByText(t("import.run.done"))).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.created"), { count: rows.length }))
    ).toBeVisible()

    // The side effect is checked through the API, not only on screen.
    const units = await listUnits(request, account.accessToken, org.id)
    for (const r of rows) {
      expect(units.map((u) => u.symbol)).toContain(r.symbol)
    }
  })
})
