import { expect, type APIRequestContext, type Page } from "@playwright/test"
import { copy } from "./copy.ts"
import { API_URL } from "./env.ts"

const t = copy("data-exchange")

/** Fill a "{name}" placeholder the way the app does, so specs read the locale file. */
export const fill = (text: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce(
    (s, [k, v]) => s.replace(`{${k}}`, String(v)),
    text
  )

export interface UnitRow {
  name: string
  symbol: string
}

/** Arrange/verify helper: the organization's units, read through the real API. */
export async function listUnits(
  request: APIRequestContext,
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

/** Opens the import screen and chooses the Units data type. */
export async function startUnitsImport(page: Page, orgId: string) {
  await page.goto(`/organization/${orgId}/data/import`)
  await page.getByLabel(t("import.entity")).selectOption({ label: "Units" })
}

export async function chooseFile(
  page: Page,
  name: string,
  mimeType: string,
  content: string
) {
  await page.locator("#import-file").setInputFiles({
    name,
    mimeType,
    buffer: Buffer.from(content, "utf8"),
  })
}

/** From the chosen file through upload, analysis and a saved mapping, to the check step. */
export async function uploadAndMap(
  page: Page,
  rowCount: number,
  fields: string[] = ["name", "symbol", "type"]
) {
  await expect(
    page.getByText(fill(t("import.rowsFound"), { count: rowCount }))
  ).toBeVisible()
  await page.getByRole("button", { name: t("import.upload") }).click()
  await expect(
    page.getByText(fill(t("import.rowsStaged"), { count: rowCount }))
  ).toBeVisible()
  await page.getByRole("button", { name: t("import.continue") }).click()
  // The suggestion arrives after the step renders, so wait for it before saving.
  for (const field of fields) {
    await expect(page.locator(`#map-${field}`)).toHaveValue(field)
  }
  await page.getByRole("button", { name: t("import.mapping.save") }).click()
  await expect(
    page.getByText(fill(t("import.mapping.saved"), { version: 1 }))
  ).toBeVisible()
  await page.getByRole("button", { name: t("import.continue") }).click()
}
