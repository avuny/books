import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"

/**
 * An empty state must never render for a failed request (#1049).
 *
 * Three states, one test each, on the mode workspace screen - the issue's first instance -
 * plus the items list as the DataTable regression: a 404 says the request failed and offers
 * a retry, a 403 says access is refused (with the server's reason), and only a valid empty
 * response says there is nothing here. The failure and refusal tests fail without the fix:
 * the workspace rendered one generic sentence for everything, and the items list rendered
 * its first-run copy.
 *
 * Failure injection only; auth, organization and every other read use the real API/DB.
 */
const common = copy("common")
const workspaceCopy = copy("navigation") // the workspace namespace is the navigation bundle on disk
const BOOT = { timeout: 30_000 }

const workspacePattern = (orgId: string) =>
  `**/api/organizations/${orgId}/workspace*`

test("a missing route (404) says the request failed and offers a retry", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  const pattern = workspacePattern(org.id)
  await page.route(pattern, (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({
        type: "domain",
        success: false,
        code: "NOT_FOUND",
        message: "Not found",
      }),
    })
  )
  await page.goto(`/organization/${org.id}/workspace`)

  const state = page.getByTestId("workspace-error")
  await expect(state).toBeVisible(BOOT)
  await expect(state).toContainText(common("queryError.failed.title"))
  await expect(state).toContainText(common("queryError.failed.description"))
  await expect(
    state.getByRole("button", { name: common("queryError.failed.retry") })
  ).toBeVisible()
  // The one thing it must never say on a failed request.
  await expect(
    page.getByText(workspaceCopy("empty"))
  ).not.toBeVisible()
  await testInfo.attach("workspace-404", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })

  // Retry recovers the real screen once the wire is fixed.
  await page.unroute(pattern)
  await state
    .getByRole("button", { name: common("queryError.failed.retry") })
    .click()
  await expect(page.getByTestId("workspace-error")).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: workspaceCopy("title") })
  ).toBeVisible(BOOT)
})

test("a refused request (403) says access is refused, with the server's reason", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  await page.route(workspacePattern(org.id), (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({
        type: "domain",
        success: false,
        code: "WORKSPACE_FORBIDDEN",
        message: "The workspace is not in your plan.",
      }),
    })
  )
  await page.goto(`/organization/${org.id}/workspace`)

  const state = page.getByTestId("workspace-error")
  await expect(state).toBeVisible(BOOT)
  await expect(state).toContainText(common("queryError.forbidden.title"))
  await expect(state).toContainText(common("queryError.forbidden.description"))
  // The reason, as the server sent it - "which permission or plan", not "nothing here".
  await expect(state).toContainText("The workspace is not in your plan.")
  // A refusal is not transient, so it offers no retry; and it is never an empty mode.
  await expect(
    state.getByRole("button", { name: common("queryError.failed.retry") })
  ).toHaveCount(0)
  await expect(page.getByText(workspaceCopy("empty"))).not.toBeVisible()
  await testInfo.attach("workspace-403", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})

test("a valid empty response is the only thing that says there is nothing to open", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  await page.route(workspacePattern(org.id), (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          orgId: org.id,
          selectedModeId: "main",
          fallbackApplied: false,
          availableModes: [
            {
              modeId: "main",
              label: "Main",
              applicationKey: "ims",
              versionId: "v1",
              isDefault: true,
              sections: [],
            },
          ],
          widgets: [],
          version: 1,
        },
      }),
    })
  )
  await page.goto(`/organization/${org.id}/workspace`)

  await expect(page.getByText(workspaceCopy("empty"))).toBeVisible(BOOT)
  await expect(page.getByTestId("workspace-error")).toHaveCount(0)
  await testInfo.attach("workspace-empty", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})

test("the items list says the request failed instead of rendering its first run", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  await page.route(`**/api/organizations/${org.id}/items?*`, (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false }),
    })
  )
  await page.goto(`/organization/${org.id}/items`)

  // The table renders its empty/error state twice (desktop and mobile wrappers, both in
  // the DOM), so every assertion scopes to the visible copy.
  const state = page.getByTestId("item-list-error").filter({ visible: true })
  await expect(state).toBeVisible(BOOT)
  await expect(state).toContainText(common("queryError.failed.title"))
  await expect(
    state.getByRole("button", { name: common("queryError.failed.retry") })
  ).toBeVisible()
  // A broken wire must never read as a brand-new organization.
  await expect(
    page.getByTestId("item-list-first-run").filter({ visible: true })
  ).toHaveCount(0)
  await testInfo.attach("items-500", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})
