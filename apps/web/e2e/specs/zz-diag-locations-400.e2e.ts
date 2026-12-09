import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { API_URL } from "../support/env.ts"

/**
 * Diagnostic only, never merged: record every API call the location screen makes and fail with the
 * list so the rejected parameter of #1195 can be read from the CI log instead of guessed.
 */
test("record what the location screen asks the API", async ({
  signedInPage: page,
  account,
  request,
}) => {
  const org = await createOrganization(request, account)
  const created = await request.post(
    `${API_URL}/api/warehouse/organizations/${org.id}/warehouses`,
    {
      data: {
        code: `DG${uniqueId().slice(-6).toUpperCase()}`,
        name: "Diagnostic Warehouse",
        createDefaultLocation: true,
      },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  expect(created.ok(), await created.text()).toBe(true)
  const { id } = (await created.json()) as { id: string }

  const seen: string[] = []
  page.on("response", (response) => {
    const url = response.url()
    if (!url.includes("/api/")) return
    const entry = `${response.status()} ${response.request().method()} ${url}`
    seen.push(entry)
    if (response.status() >= 400) {
      void response
        .text()
        .then((body) => seen.push(`  body: ${body.slice(0, 800)}`))
        .catch(() => seen.push("  body: <unreadable>"))
    }
  })

  await page.goto(`/organization/${org.id}/warehouses/${id}/locations`)
  await page.waitForTimeout(8000)

  const interesting = seen.filter((line) => line.includes("/locations") || line.includes("body:"))
  expect(interesting, `API traffic for the location screen:\n${seen.join("\n")}`).toEqual([])
})
