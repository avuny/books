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
 * Interception is by predicate, not a guessed URL pattern, and every test proves the
 * injection fired with waitForRequest: a test whose mock never reached the app fails
 * loudly instead of passing because the app happened to render the same thing (#1130
 * review). Pathname predicates stay valid whatever prefix the client generates.
 */
const common = copy("common")
const workspaceCopy = copy("navigation") // the workspace namespace is the navigation bundle on disk
const BOOT = { timeout: 30_000 }

// The client URL is a fact read from the shard trace, not a guess: the workspace query
// calls /api/workspace/<orgId>/workspace (the generated client's own prefix), and the
// items list calls /api/item/organizations/<orgId>/items. Both predicates pin the org
// id and the trailing segment, so they survive either prefix shape.
const isWorkspaceApi = (orgId: string) => (url: URL) =>
  url.pathname.includes("/api/") && url.pathname.endsWith(`/${orgId}/workspace`)

const isItemsListApi = (orgId: string) => (url: URL) =>
  url.pathname.includes("/api/") && url.pathname.endsWith(`/${orgId}/items`)

// page.route matches on the URL, page.waitForRequest on the request: one wrapper adapts
// a URL predicate to the request shape instead of two copies of each predicate.
const asRequest =
  (match: (url: URL) => boolean) => (request: { url: () => string }) =>
    match(new URL(request.url()))

const fulfillJson = (status: number, body: unknown) => (route: import("@playwright/test").Route) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) })

test("a missing route (404) says the request failed and offers a retry", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  const handler = fulfillJson(404, {
    type: "domain",
    success: false,
    code: "NOT_FOUND",
    message: "Not found",
  })
  await page.route(isWorkspaceApi(org.id), handler)
  const workspaceRequest = page.waitForRequest(asRequest(isWorkspaceApi(org.id)), BOOT)
  await page.goto(`/organization/${org.id}/workspace`)
  await workspaceRequest // the injection reached the app, or this test fails here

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
  await page.unroute(isWorkspaceApi(org.id), handler)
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
  await page.route(
    isWorkspaceApi(org.id),
    fulfillJson(403, {
      type: "domain",
      success: false,
      code: "WORKSPACE_FORBIDDEN",
      message: "The workspace is not in your plan.",
    })
  )
  const workspaceRequest = page.waitForRequest(asRequest(isWorkspaceApi(org.id)), BOOT)
  await page.goto(`/organization/${org.id}/workspace`)
  await workspaceRequest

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
  await page.route(
    isWorkspaceApi(org.id),
    fulfillJson(200, {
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
    })
  )
  const workspaceRequest = page.waitForRequest(asRequest(isWorkspaceApi(org.id)), BOOT)
  await page.goto(`/organization/${org.id}/workspace`)
  await workspaceRequest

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
  await page.route(isItemsListApi(org.id), fulfillJson(500, { success: false }))
  const itemsRequest = page.waitForRequest(asRequest(isItemsListApi(org.id)), BOOT)
  await page.goto(`/organization/${org.id}/items`)
  await itemsRequest

  // The table renders its error state in both wrappers (desktop table cell and mobile
  // card list), exactly like the empty state it replaces - both are in the DOM, so the
  // assertion scopes to the visible copy rather than pretending one wrapper opted out.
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
