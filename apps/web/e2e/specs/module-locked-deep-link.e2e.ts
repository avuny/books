import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { PRODUCT_MODULES } from "@avuny/contracts/modules"

import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

/**
 * #1080: a screen whose module this organization cannot use says so, however it was reached.
 *
 * The sidebar stopped offering a switched-off module in #1099, but a bookmark or a pasted link
 * still rendered the screen in full with a working New button, and the refusal only arrived after
 * Save. These two cases take that path directly: a deep link to /customers with sales off renders
 * the locked state and no list, and switching sales on restores the same link.
 *
 * Arrangement is through the real API, and the module state is read rather than assumed: a fresh
 * organization may have sales switched off (the state this issue reports) or locked (not in its
 * plan), and the second case is only meaningful in the first.
 */
const party = copy("party")
const organization = copy("organization")

/** The panel names the module from the product catalog, so the assertion reads the same source. */
const salesLabel = PRODUCT_MODULES.sales.label.en
const BOOT = { timeout: 30_000 }

const modulesUrl = (orgId: string) =>
  `${API_URL}/api/organizationModule/organizations/${orgId}/modules`

const auth = (token: string) => ({ authorization: `Bearer ${token}` })

/** The module states the screen reads, as the web client reads them. */
async function moduleState(
  request: import("@playwright/test").APIRequestContext,
  orgId: string,
  token: string,
  key: string
): Promise<string> {
  const res = await request.get(modulesUrl(orgId), {
    headers: auth(token),
  })
  expect(res.ok(), await res.text()).toBe(true)
  const body = (await res.json()) as {
    data: { modules: { key: string; state: string }[] }
  }
  const row = body.data.modules.find((m) => m.key === key)
  expect(row, `${key} is not in the module list`).toBeTruthy()
  return row!.state
}

/** Switch one module through the real API; the response envelope is { success, data }. */
async function setModule(
  request: import("@playwright/test").APIRequestContext,
  orgId: string,
  token: string,
  key: string,
  enabled: boolean
): Promise<void> {
  const res = await request.put(`${modulesUrl(orgId)}/${key}`, {
    data: { enabled },
    headers: auth(token),
  })
  expect(res.ok(), await res.text()).toBe(true)
}

test("a deep link to a switched-off module renders the locked state, not the screen", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  // A fresh organization is the state this issue reports, and it has to be created without the
  // suite's sales switch: switching an enabled module off lands it in `winding_down`, where the
  // guard deliberately still renders the screen, so the `off` state only comes from an organization
  // that never had the module on.
  const org = await createOrganization(request, account, {
    switchOnModules: false,
  })

  await page.goto(`/organization/${org.id}/customers`)

  const state = page.getByTestId("module-locked-state")
  await expect(state).toBeVisible(BOOT)
  await expect(state).toHaveAttribute("data-module", "sales")
  // It names the module, and it offers the one place that changes the answer.
  await expect(state).toContainText(salesLabel)
  await expect(
    state.getByRole("link", { name: organization("modules.gate.action") })
  ).toBeVisible()
  // The screen itself must not render behind it: no customer list, so nothing to fill in.
  await expect(
    page.getByRole("heading", { name: party("list.CUSTOMER.title") })
  ).toHaveCount(0)

  await testInfo.attach("customers-module-off", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})

test("switching the module on restores the screen at the same link", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account, {
    switchOnModules: false,
  })
  const before = await moduleState(
    request,
    org.id,
    account.accessToken,
    "sales"
  )
  test.skip(
    before === "locked",
    "sales is not in this organization's plan, so it cannot be switched on; the locked state is covered by the first case"
  )
  await setModule(request, org.id, account.accessToken, "sales", false)

  await page.goto(`/organization/${org.id}/customers`)
  await expect(page.getByTestId("module-locked-state")).toBeVisible(BOOT)

  await setModule(request, org.id, account.accessToken, "sales", true)
  await page.reload()

  await expect(page.getByTestId("module-locked-state")).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: party("list.CUSTOMER.title") })
  ).toBeVisible(BOOT)

  await testInfo.attach("customers-module-on", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})
