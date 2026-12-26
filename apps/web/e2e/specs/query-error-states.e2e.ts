import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { enableHrModulesForE2E } from "../support/hr-modules.ts"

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
const unitCopy = copy("unit")
const workspaceCopy = copy("navigation") // the workspace namespace is the navigation bundle on disk
const BOOT = { timeout: 30_000 }

// The client URL is a fact read from the shard trace, not a guess: the workspace query
// calls /api/organizations/<orgId>/workspace (the /organizations mount plus the route's
// own /{orgId}/workspace; #1684 was the generated client calling /api/workspace/... when
// routes.config.json lacked the mount override), and the items list calls
// /api/item/organizations/<orgId>/items. Both predicates pin the org id and the
// trailing segment, so they survive either prefix shape.
const isWorkspaceApi = (orgId: string) => (url: URL) =>
  url.pathname.includes("/api/") && url.pathname.endsWith(`/${orgId}/workspace`)

const isItemsListApi = (orgId: string) => (url: URL) =>
  url.pathname.includes("/api/") && url.pathname.endsWith(`/${orgId}/items`)

// page.route matches on the URL, page.waitForRequest on the request: one wrapper adapts
// a URL predicate to the request shape instead of two copies of each predicate.
const asRequest =
  (match: (url: URL) => boolean) => (request: { url: () => string }) =>
    match(new URL(request.url()))

const fulfillJson =
  (status: number, body: unknown) =>
  (route: import("@playwright/test").Route) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    })

test("a missing route (404) says the request failed and offers a retry", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  // One reference for both route and unroute: playwright's unroute compares function
  // matchers with ===, so a second isWorkspaceApi(org.id) call would leave the 404
  // installed and the retry would never reach the real server.
  const ws = isWorkspaceApi(org.id)
  const handler = fulfillJson(404, {
    type: "domain",
    success: false,
    code: "NOT_FOUND",
    message: "Not found",
  })
  await page.route(ws, handler)
  const workspaceRequest = page.waitForRequest(asRequest(ws), BOOT)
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
  await expect(page.getByText(workspaceCopy("empty"))).not.toBeVisible()
  await testInfo.attach("workspace-404", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })

  // Retry recovers the real screen once the wire is fixed. Prove the repair reached
  // the server: the retried request must come back 200 before the state can clear.
  await page.unroute(ws, handler)
  const retried = page.waitForResponse(
    (response) => ws(new URL(response.url())) && response.status() === 200,
    BOOT
  )
  await state
    .getByRole("button", { name: common("queryError.failed.retry") })
    .click()
  await retried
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
  const workspaceRequest = page.waitForRequest(
    asRequest(isWorkspaceApi(org.id)),
    BOOT
  )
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
        applications: [],
        globals: [],
        selectedModeId: "main",
        fallbackApplied: false,
        availableModes: [
          {
            modeId: "main",
            label: "Main",
            icon: "box",
            layout: "standard",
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
  const workspaceRequest = page.waitForRequest(
    asRequest(isWorkspaceApi(org.id)),
    BOOT
  )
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
  const itemsRequest = page.waitForRequest(
    asRequest(isItemsListApi(org.id)),
    BOOT
  )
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

/**
 * #1177 slice 1: the five inventory master-data lists. Each one rendered its first-run
 * copy for a request that failed, so a broken wire read as "this organization has no
 * units yet". The predicate pins the org id and the trailing segment of each list call,
 * so it holds whatever prefix the generated client uses; the error-state test id comes
 * from the wiring in each list component.
 *
 * Slice 2 extends the same loop to the two inventory operations lists: the stock
 * movement ledger and the inventory adjustment list, which rendered their empty copy
 * for a failed request the same way.
 *
 * Slice 3 adds the five document lists: purchase orders, sales orders, bills of
 * materials, assembly orders and assembly cost types. Same loop, same assertion, so a
 * list that stops passing its error through fails here rather than on a screenshot.
 */
const isListApi = (orgId: string, segment: string) => (url: URL) =>
  url.pathname.includes("/api/") &&
  url.pathname.endsWith(`/${orgId}/${segment}`)

const screens = [
  {
    segment: "units",
    path: "units",
    testId: "unit-list-error",
    shot: "units-500",
  },
  {
    segment: "unit-collections",
    path: "unit-collections",
    testId: "unit-collection-list-error",
    shot: "unit-collections-500",
  },
  {
    segment: "item-categories",
    path: "item-categories",
    testId: "item-category-list-error",
    shot: "item-categories-500",
  },
  {
    segment: "warehouses",
    path: "warehouses",
    testId: "warehouse-list-error",
    shot: "warehouses-500",
  },
  // #1177 slice 2: inventory operations.
  {
    segment: "stock-movements",
    path: "stock-movements",
    testId: "stock-movement-table-error",
    shot: "stock-movements-500",
  },
  {
    segment: "inventory-adjustments",
    path: "inventory-adjustments",
    testId: "inventory-adjustment-list-error",
    shot: "inventory-adjustments-500",
  },
  // #1177 slice 3: the five document lists.
  {
    segment: "purchase-orders",
    path: "purchase-orders",
    testId: "purchase-order-list-error",
    shot: "purchase-orders-500",
  },
  {
    segment: "sales-orders",
    path: "sales-orders",
    testId: "sales-order-list-error",
    shot: "sales-orders-500",
  },
  {
    segment: "boms",
    path: "boms",
    testId: "bom-list-error",
    shot: "boms-500",
  },
  {
    segment: "assembly-orders",
    path: "assembly-orders",
    testId: "assembly-order-list-error",
    shot: "assembly-orders-500",
  },
  {
    segment: "assembly-cost-types",
    path: "assembly-cost-types",
    testId: "assembly-cost-type-list-error",
    shot: "assembly-cost-types-500",
  },
  // #1177 slice 4: the organization and access screens. The party list is one component on two
  // routes (customers and vendors), and both ask the same /parties endpoint, so both routes get
  // a case: a broken wire on either one used to read as "no customers yet".
  {
    segment: "parties",
    path: "customers",
    // Two routes share the party list and its API segment, so each case needs a name of its own:
    // the loop titles a test by it, and two cases titled "the parties list" fail as duplicates.
    name: "customers",
    testId: "party-list-error",
    shot: "customers-500",
  },
  {
    segment: "parties",
    path: "vendors",
    name: "vendors",
    testId: "party-list-error",
    shot: "vendors-500",
  },
  {
    segment: "roles",
    path: "roles",
    testId: "role-list-error",
    shot: "roles-500",
  },
  {
    segment: "members",
    path: "users",
    testId: "member-list-error",
    shot: "users-500",
  },
  {
    segment: "invitations",
    path: "invitations",
    testId: "invitation-list-error",
    shot: "invitations-500",
  },
] as const

for (const screen of screens) {
  const title = "name" in screen ? screen.name : screen.segment
  test(`the ${title} list says the request failed instead of an empty list`, async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const api = isListApi(org.id, screen.segment)
    await page.route(api, fulfillJson(500, { success: false }))
    const hit = page.waitForRequest(asRequest(api), BOOT)
    await page.goto(`/organization/${org.id}/${screen.path}`)
    await hit

    // Both wrappers (desktop table and mobile card list) are in the DOM, exactly as the
    // empty state they replace, so the assertion scopes to the visible copy.
    const state = page.getByTestId(screen.testId).filter({ visible: true })
    await expect(state).toBeVisible(BOOT)
    await expect(state).toContainText(common("queryError.failed.title"))
    await expect(
      state.getByRole("button", { name: common("queryError.failed.retry") })
    ).toBeVisible()
    await testInfo.attach(screen.shot, {
      body: await page.screenshot({ fullPage: true, animations: "disabled" }),
      contentType: "image/png",
    })
  })
}

test("the locations list says the request failed instead of an empty list", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  // The screen hangs off a warehouse, so one has to exist before the list is reachable.
  const created = await request.post(
    `${API_URL}/api/warehouse/organizations/${org.id}/warehouses`,
    {
      data: {
        code: `EL${uniqueId().slice(-6).toUpperCase()}`,
        name: `E2E Location List WH ${uniqueId().slice(-4)}`,
        createDefaultLocation: true,
      },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  expect(created.ok(), await created.text()).toBe(true)
  // The API wraps every response in { success, data }; reading `.id` off the envelope root gives
  // undefined, and a URL with "undefined" in it still matches a predicate that pins only the
  // trailing segment, so the case would pass while the screen asked for no warehouse at all.
  const warehouse = ((await created.json()) as { data: { id: string } }).data
  expect(warehouse.id).toMatch(/^[0-9a-f-]{36}$/)

  const api = isListApi(org.id, "locations")
  await page.route(api, fulfillJson(500, { success: false }))
  const hit = page.waitForRequest(asRequest(api), BOOT)
  await page.goto(
    `/organization/${org.id}/warehouses/${warehouse.id}/locations`
  )
  // The list the screen asks for must name this warehouse, not an empty or literal "undefined".
  expect(new URL((await hit).url()).searchParams.get("warehouseId")).toBe(
    warehouse.id
  )

  const state = page
    .getByTestId("location-list-error")
    .filter({ visible: true })
  await expect(state).toBeVisible(BOOT)
  await expect(state).toContainText(common("queryError.failed.title"))
  await expect(
    state.getByRole("button", { name: common("queryError.failed.retry") })
  ).toBeVisible()
  await testInfo.attach("locations-500", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})

/**
 * #1282: a refetch that fails after a successful load keeps the rows it had, with no error
 * and no retry, so the list looks current while showing data that may be minutes old.
 *
 * The first-load case above is unchanged: a failed first request replaces the empty slot with
 * the error state. This case is the other one - rows on screen, then a failed request for the
 * same list - and the fix has to keep the rows, because throwing away data a person can still
 * work from is worse than showing it with a warning.
 *
 * The units list is the subject because a fresh organization can be given one unit through the
 * API, so the rows exist before the wire breaks. The refetch is the one this app really makes:
 * `staleTime` is 30s and `refetchOnWindowFocus` is off, so a person does not trigger a reread by
 * typing (a search term is a different query key, which has no rows to keep and correctly shows
 * the first-load state). A save does - creating a unit invalidates the list - so the second half
 * of this test creates one through the dialog while only the list read is broken, and then clicks
 * the retry and waits for the new unit to appear.
 */
test("a failed refetch keeps the rows and says they may be stale", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  const id = uniqueId().slice(-6)
  const name = `E2E Stale Unit ${id}`
  const created = await request.post(
    `${API_URL}/api/unit/organizations/${org.id}/units`,
    {
      data: { name, symbol: `st${id}`, type: "count" },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  expect(created.ok(), await created.text()).toBe(true)

  const api = isListApi(org.id, "units")
  // The create POST is the same path as the list GET, so the injection pins the method: the save
  // has to reach the real API, because the save is what asks for the list again.
  const isListRead = (request: { url: () => string; method: () => string }) =>
    request.method() === "GET" && api(new URL(request.url()))

  await page.goto(`/organization/${org.id}/units`)
  // Rows on screen before anything breaks: this is the state the fix has to preserve.
  await expect(page.getByText(name).filter({ visible: true })).toBeVisible(BOOT)
  await expect(page.getByTestId("unit-list-stale-error")).toHaveCount(0)

  // Break the list read only, then refetch it the way this app refetches.
  const fail = fulfillJson(500, { success: false })
  await page.route(api, (route) =>
    route.request().method() === "GET" ? fail(route) : route.continue()
  )
  const refetched = page.waitForRequest(isListRead, BOOT)
  const saved = `E2E Refetch Unit ${id}`
  await page
    .getByRole("button", { name: unitCopy("actions.create") })
    .filter({ visible: true })
    .click()
  const dialog = page.getByRole("dialog")
  // exact: the dialog also carries "Name (Arabic)" (#1223), which a
  // substring label match would hit as a second element.
  await dialog
    .getByLabel(unitCopy("fields.name.label"), { exact: true })
    .fill(saved)
  await dialog.getByLabel(unitCopy("fields.symbol.label")).fill(`rf${id}`)
  await dialog
    .getByRole("button", { name: unitCopy("create.submitLabel") })
    .click()
  await refetched // the invalidation reached the app, or this test fails here

  const stale = page
    .getByTestId("unit-list-stale-error")
    .filter({ visible: true })
  await expect(stale).toBeVisible(BOOT)
  await expect(stale).toContainText(common("queryError.failed.title"))
  await expect(
    stale.getByRole("button", { name: common("queryError.failed.retry") })
  ).toBeVisible()
  // The rows stayed: the point of the fix is that they are kept, not replaced by the panel that
  // fills the empty slot on a first-load failure.
  await expect(page.getByText(name).filter({ visible: true })).toBeVisible()
  await expect(page.getByTestId("unit-list-error")).toHaveCount(0)
  // And the empty copy still must not appear, exactly as in the first-load case.
  await expect(page.getByText(unitCopy("empty.title"))).toHaveCount(0)
  await testInfo.attach("units-stale-500", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })

  // The retry has to clear it and bring the save into view: repair the wire, click, and wait for
  // the repaired read rather than for the banner to disappear on its own.
  await page.unroute(api)
  const retried = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      api(new URL(response.url())) &&
      response.status() === 200,
    BOOT
  )
  await stale
    .getByRole("button", { name: common("queryError.failed.retry") })
    .click()
  await retried
  await expect(page.getByTestId("unit-list-stale-error")).toHaveCount(0)
  await expect(page.getByText(saved).filter({ visible: true })).toBeVisible(
    BOOT
  )
})

/**
 * The same behaviour on a screen with more than one list table (#1282 follow-up).
 *
 * The units case above proves it on a screen with one table. Holidays carries three - holiday
 * calendars, overtime rules and holidays - each bound to its own query, its own stale banner and
 * its own retry, and the failure a per-file guard cannot see is a banner or a retry wired to the
 * wrong one of them. So the retry here is proved by the endpoint it reads: after the click, the
 * repaired request that has to come back is the holiday-calendars one, not the holidays one.
 *
 * The tables are on tabs, so only one is mounted at a time. The sibling check is therefore after
 * the switch: the holidays table renders its own rows with no banner while the calendars query is
 * the one that was broken.
 */
const attendanceCopy = copy("attendance")

const isHolidayCalendarsApi = (orgId: string) => (url: URL) =>
  url.pathname.includes("/api/") &&
  url.pathname.endsWith(`/${orgId}/hr/holiday-calendars`)

test("a failed refetch on a multi-table screen banners and retries only its own table", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  await enableHrModulesForE2E(org.id)
  const firstCode = `E2E-${uniqueId()}`.slice(0, 32)
  const firstName = `E2E Calendar ${uniqueId()}`
  const seeded = await request.post(
    `${API_URL}/api/attendance/organizations/${org.id}/hr/holiday-calendars`,
    {
      data: { code: firstCode, nameEn: firstName, nameAr: "تقويم اختبار" },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  expect(seeded.ok(), await seeded.text()).toBe(true)

  await page.goto(`/organization/${org.id}/hr/holidays`)
  await page
    .getByRole("tab", {
      name: attendanceCopy("holiday.list.resourceTabs.calendars"),
    })
    .click()
  // Rows on screen before anything breaks: this is the state the fix has to preserve.
  await expect(page.getByText(firstName).filter({ visible: true })).toBeVisible(
    BOOT
  )
  await expect(
    page.getByTestId("holiday-calendar-list-stale-error")
  ).toHaveCount(0)

  // Break the calendars read only. The create POST shares the path, so the predicate pins the
  // method: the save has to reach the real API, because the save is what asks for the list again.
  const api = isHolidayCalendarsApi(org.id)
  // The create POST is the same path as the list GET, so the wait pins the method too. What the
  // line below claims is that the save's invalidation asked for the list again; without the pin
  // it would also resolve on the save itself.
  const isListRead = (request: { url: () => string; method: () => string }) =>
    request.method() === "GET" && api(new URL(request.url()))
  const fail = fulfillJson(500, { success: false })
  await page.route(api, (route) =>
    route.request().method() === "GET" ? fail(route) : route.continue()
  )
  const refetched = page.waitForRequest(isListRead, BOOT)
  const secondName = `E2E Refetch Calendar ${uniqueId()}`
  await page
    .getByRole("button", { name: attendanceCopy("actions.create") })
    .filter({ visible: true })
    .click()
  const dialog = page.getByRole("dialog")
  await dialog
    .getByLabel(attendanceCopy("fields.code.label"))
    .fill(`E2E-${uniqueId()}`.slice(0, 32))
  await dialog
    .getByLabel(attendanceCopy("fields.nameEn.label"))
    .fill(secondName)
  await dialog
    .getByLabel(attendanceCopy("fields.nameAr.label"))
    .fill("تقويم ثان")
  await dialog
    .getByRole("button", {
      name: attendanceCopy("holidayCalendar.create.submitLabel"),
    })
    .click()
  await refetched // the invalidation reached the app, or this test fails here

  const stale = page
    .getByTestId("holiday-calendar-list-stale-error")
    .filter({ visible: true })
  await expect(stale).toBeVisible(BOOT)
  await expect(stale).toContainText(common("queryError.failed.title"))
  await expect(
    stale.getByRole("button", { name: common("queryError.failed.retry") })
  ).toBeVisible()
  // The rows stayed, and the first-load panel did not replace them.
  await expect(
    page.getByText(firstName).filter({ visible: true })
  ).toBeVisible()
  await expect(page.getByTestId("holiday-calendar-list-error")).toHaveCount(0)
  await testInfo.attach("holiday-calendars-stale-500", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })

  // The retry has to reach the calendars query, not its sibling: the response waited for is this
  // table's own list read, and it has to come back 200 before the banner may clear.
  await page.unroute(api)
  const retried = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      api(new URL(response.url())) &&
      response.status() === 200,
    BOOT
  )
  await stale
    .getByRole("button", { name: common("queryError.failed.retry") })
    .click()
  await retried
  await expect(
    page.getByTestId("holiday-calendar-list-stale-error")
  ).toHaveCount(0)
  await expect(
    page.getByText(secondName).filter({ visible: true })
  ).toBeVisible(BOOT)

  // The sibling table is untouched: its own banner is absent when it mounts.
  await page
    .getByRole("tab", {
      name: attendanceCopy("holiday.list.resourceTabs.holidays"),
    })
    .click()
  await expect(page.getByTestId("holiday-list-stale-error")).toHaveCount(0)
  await expect(page.getByTestId("holiday-list-error")).toHaveCount(0)
})
