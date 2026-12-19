import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  uniqueId,
  type Account,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import {
  enableHrModulesForE2E,
  enableHrPerformance,
} from "../support/hr-modules.ts"

const t = copy("performance")
const tAr = copyLocale("performance", "ar")

// HR 10 Performance (#474): real browser, real API, real database.
// Each test arranges its own org and enables hr_core + hr_performance
// through the e2e-only DB helper (no HTTP endpoint, no plan change), so
// the journeys are order-independent: nothing relies on another spec's
// state, and the module is switched off again at the end of the journey
// that tests the switch (the switch itself is the behaviour under test).
//
// The journeys cover the SPEC §8 acceptance criteria: AC1 (goal weights
// must total 10000 bps to close), AC2 (a closed cycle refuses edits),
// AC3 (anonymous feedback below the minimum responder count is not
// shown), AC4 (visibility follows the manager chain); plus the
// module-gate journey (switch-off refused with blocker codes, then a
// clean switch-off and restore).
//
// Screenshots: the journeys attach the review detail, the cycle detail
// (calibration tab), the goals page (my-goals tab) and the disabled
// goals page in en and ar (snap helper, leave precedent — the Playwright
// config only screenshots on failure); Bot-001 inspects the set on the
// PR before merge (screenshot rule).
//
// Error text in dialog alerts: the server's error `message` is the
// English responseMessage when the performance i18n namespace is not
// yet registered, and the locale text once `pnpm intl:generate` runs
// (the e2e job builds the server first, which regenerates
// `i18next.ts` from `apps/server/src/api/intl/locales/` — the same
// generator follow-up recruitment and onboarding carry, D-PERF-15).
// The refusal codes are therefore asserted at the API layer, and the
// UI steps assert the dialog stays open and the state is unchanged.
//
// Performance API helpers, kept in this spec until they are needed by a
// second spec (then move them into `support/api.ts`, mirroring
// `createLead` / `listLeads`). Paths are the server's final routes
// (verified against the S1 services + the design-package endpoint
// inventory + the onboarding mount precedent in
// `apps/server/src/api/routes.ts`): the server mounts the performance
// router at `/performance`, and the route files carry the full
// `/organizations/{orgId}/hr/...` paths, so live URLs are
// `/api/performance/organizations/{orgId}/hr/goals` (etc.).
// The module switch lives on the organization-module router, mounted
// at `/organizationModule`. The S2 route stage owns these paths; if a
// path differs there, this spec moves with it.
// Route order the S2 stage must keep: `my-goals` is registered BEFORE
// `/{goalId}` (Hono matches in registration order — the onboarding
// `my-tasks` precedent).

// S2 dependency (not yet landed when this stage was written): the
// performance routes, `performance.int.test.ts`, the `enableHrPerformance`
// factory in `test-support/factories.ts` and the `int-shard-plan.json`
// entry are the S2 route stage's. This spec also depends on the S4
// staged `enable-hr-modules.ts` server script carrying `hr_performance`
// in ALL_MODULES (without it the arrange step exits 2 on an unknown
// module) and on the S4 staged MODULE_FACTS registration for the gate
// journey's 409s. The journeys are written against the S1 adapter
// (`performance.module-facts.ts` → `canDisablePerformance`) + the
// registration contract, not against a live S2 mount.

// AC4 scope (#464 scoped grants): the live resolver reads the
// actor's `hr_scope` grants, so the AC4 journey grants scope_own to
// the reviewee and scope_direct_reports to the manager, and the 404
// leg at the end of this file exercises a grant-holding outsider
// with no scope grant (own, unlinked) plus the 403 an actor without
// the grant gets.

// AC3 dependency (settings read): the S1 settings port returns null
// (no settings read exists in code), which is exactly the "setting
// unset" state D-PERF-7 describes — anonymous aggregates are not shown
// at all. The journey proves that state. When the settings owner lands
// the read, the same journey gains the threshold legs (set 3, 2
// responders → hidden; 3 responders → shown) — the int test already
// covers them through fakes.

// AC2 dependency (revision insert): the S1 service lists revisions but
// exposes no insert route — the 28-endpoint inventory has no POST
// revisions endpoint and the repository's `insertRevision` has no
// service caller. The journey asserts the closed-cycle refusals and
// that the revisions list is empty; the "correction writes a revision
// entry" leg needs an S2 insert route (or a service path) before it can
// be journeyed.

// AC3 UI note: the S3 feedback list renders respondent / anonymity /
// status / submitted columns and no response column, so no response
// text — anonymous or named — ever appears on the review detail page.
// The UI leg therefore asserts the anonymous response text is absent;
// the API leg (response null vs non-null) carries the criterion.

// Close-dialog note: the S3 close dialogs render a failed close's
// server error as a page-level `<p role="alert">` sibling of the
// ConfirmDialog, behind the open modal — it is not reachable in the
// accessibility tree while the dialog is open. The journeys assert the
// dialog stays open and the review stays REVIEWED, with the 409 code
// asserted at the API layer (same shape as the onboarding post-dialog
// precedent, where the refusal lived inside the dialog).

const PERFORMANCE_MOUNT = "/performance"
const EMPLOYEE_MOUNT = "/employee"
const MODULES_MOUNT = "/organizationModule"

const GOALS_BASE = (orgId: string) =>
  `${PERFORMANCE_MOUNT}/organizations/${orgId}/hr/goals`
const CYCLES_BASE = (orgId: string) =>
  `${PERFORMANCE_MOUNT}/organizations/${orgId}/hr/reviews/cycles`
const TEMPLATES_BASE = (orgId: string, cycleId: string) =>
  `${CYCLES_BASE(orgId)}/${cycleId}/templates`
const REVIEWS_BASE = (orgId: string) =>
  `${PERFORMANCE_MOUNT}/organizations/${orgId}/hr/reviews`
const FEEDBACK_BASE = (orgId: string, reviewId: string) =>
  `${REVIEWS_BASE(orgId)}/${reviewId}/feedback`
const REVISIONS_BASE = (orgId: string, reviewId: string) =>
  `${REVIEWS_BASE(orgId)}/${reviewId}/revisions`
const EMPLOYEE_BASE = (orgId: string) =>
  `${EMPLOYEE_MOUNT}/organizations/${orgId}/hr/employees`
const MODULE_SWITCH_BASE = (orgId: string) =>
  `${MODULES_MOUNT}/organizations/${orgId}/modules`

interface Envelope<T> {
  success: boolean
  data: T
}

interface ErrorBody {
  success: boolean
  code?: string
  error?: { code?: string }
  blockers?: { code?: string }[]
}

async function apiPost<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<T> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

async function apiPostExpectError(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<{ status: number; code: string }> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`POST ${path} unexpectedly succeeded`)
  }
  // The API envelope carries the code at the top level
  // (`handleResult` returns `{ success: false, code, message, type }`).
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

async function apiGet<T>(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<T> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `GET ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

async function apiGetExpectError(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<{ status: number; code: string }> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json().catch(() => ({}))) as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`GET ${path} unexpectedly succeeded`)
  }
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

async function apiPatch<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<T> {
  const res = await request.patch(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `PATCH ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

async function apiPatchExpectError(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<{ status: number; code: string }> {
  const res = await request.patch(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`PATCH ${path} unexpectedly succeeded`)
  }
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

async function apiDelete(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<void> {
  const res = await request.delete(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  if (!res.ok() && res.status() !== 204) {
    throw new Error(`DELETE ${path} failed: ${res.status()}`)
  }
}

async function apiDeleteExpectError(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<{ status: number; code: string }> {
  const res = await request.delete(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json().catch(() => ({}))) as ErrorBody
  if (res.ok() || res.status() === 204) {
    throw new Error(`DELETE ${path} unexpectedly succeeded`)
  }
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

export interface Employee {
  id: string
  orgId: string
  code: string
  status: string
  firstNameEn: string
  lastNameEn: string
}

export interface Goal {
  id: string
  orgId: string
  employeeId: string
  cycleId: string | null
  title: string
  weightBps: number
  status: string
}

export interface ReviewCycle {
  id: string
  orgId: string
  name: string
  periodStart: string
  periodEnd: string
  status: string
}

export interface ReviewTemplate {
  id: string
  orgId: string
  cycleId: string
  name: string
  isActive: boolean
}

export interface Review {
  id: string
  orgId: string
  cycleId: string
  employeeId: string
  employeeName: string | null
  templateId: string | null
  status: string
  finalRating: number | null
}

export interface FeedbackRequest {
  id: string
  orgId: string
  reviewId: string
  respondentId: string
  respondentName: string | null
  isAnonymous: boolean
  status: string
  response: { rating?: number | null; text?: string | null } | null
  submittedAt: string | null
}

export interface ReviewRevision {
  id: string
  orgId: string
  reviewId: string
  changedField: string
  reason: string
}

interface OffsetList<T> {
  items: T[]
  total: number
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  overrides: { userId?: string; managerId?: string } = {}
): Promise<Employee> {
  return apiPost<Employee>(
    request,
    EMPLOYEE_BASE(orgId),
    {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
      ...overrides,
    },
    account.accessToken
  )
}

async function activateEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string
): Promise<Employee> {
  return apiPatch<Employee>(
    request,
    `${EMPLOYEE_BASE(orgId)}/${employeeId}`,
    { status: "ACTIVE" },
    account.accessToken
  )
}

async function createCycle(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<ReviewCycle> {
  return apiPost<ReviewCycle>(
    request,
    CYCLES_BASE(orgId),
    {
      name: `E2E Cycle ${uniqueId()}`,
      periodStart: "2026-01-01",
      periodEnd: "2026-12-31",
    },
    account.accessToken
  )
}

async function openCycle(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  cycleId: string
): Promise<ReviewCycle> {
  return apiPatch<ReviewCycle>(
    request,
    `${CYCLES_BASE(orgId)}/${cycleId}`,
    { status: "OPEN" },
    account.accessToken
  )
}

async function createTemplate(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  cycleId: string
): Promise<ReviewTemplate> {
  return apiPost<ReviewTemplate>(
    request,
    TEMPLATES_BASE(orgId, cycleId),
    {
      name: `E2E Template ${uniqueId()}`,
      sections: [{ key: "quality", title: "Quality of work", sortOrder: 1 }],
      ratingScale: {
        min: 1,
        max: 5,
        labels: [
          { value: 1, label: "Needs improvement" },
          { value: 2, label: "Developing" },
          { value: 3, label: "Meets expectations" },
          { value: 4, label: "Exceeds expectations" },
          { value: 5, label: "Outstanding" },
        ],
      },
      isActive: true,
    },
    account.accessToken
  )
}

async function createGoal(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { employeeId: string; cycleId?: string | null; weightBps: number }
): Promise<Goal> {
  return apiPost<Goal>(
    request,
    GOALS_BASE(orgId),
    {
      title: `E2E Goal ${uniqueId()}`,
      cycleId: data.cycleId ?? null,
      employeeId: data.employeeId,
      weightBps: data.weightBps,
    },
    account.accessToken
  )
}

async function updateGoalWeight(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  goalId: string,
  weightBps: number
): Promise<Goal> {
  return apiPatch<Goal>(
    request,
    `${GOALS_BASE(orgId)}/${goalId}`,
    { weightBps },
    account.accessToken
  )
}

async function createReview(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { cycleId: string; employeeId: string; templateId?: string }
): Promise<Review> {
  return apiPost<Review>(
    request,
    REVIEWS_BASE(orgId),
    data,
    account.accessToken
  )
}

async function getReview(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string
): Promise<Review> {
  return apiGet<Review>(
    request,
    `${REVIEWS_BASE(orgId)}/${reviewId}`,
    account.accessToken
  )
}

async function listReviews(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<OffsetList<Review>> {
  return apiGet<OffsetList<Review>>(
    request,
    REVIEWS_BASE(orgId),
    account.accessToken
  )
}

async function moveReview(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string,
  status: string
): Promise<Review> {
  return apiPatch<Review>(
    request,
    `${REVIEWS_BASE(orgId)}/${reviewId}`,
    { status },
    account.accessToken
  )
}

/** Walk a review DRAFT → IN_PROGRESS → SUBMITTED → REVIEWED (D-PERF-17). */
async function reviewToReviewed(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string
): Promise<Review> {
  await moveReview(request, account, orgId, reviewId, "IN_PROGRESS")
  await moveReview(request, account, orgId, reviewId, "SUBMITTED")
  return moveReview(request, account, orgId, reviewId, "REVIEWED")
}

async function closeReview(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string
): Promise<Review> {
  return apiPost<Review>(
    request,
    `${REVIEWS_BASE(orgId)}/${reviewId}/close`,
    {},
    account.accessToken
  )
}

async function createFeedbackRequest(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string,
  data: { respondentId: string; isAnonymous: boolean }
): Promise<FeedbackRequest> {
  return apiPost<FeedbackRequest>(
    request,
    FEEDBACK_BASE(orgId, reviewId),
    data,
    account.accessToken
  )
}

async function listFeedbackRequests(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string
): Promise<OffsetList<FeedbackRequest>> {
  return apiGet<OffsetList<FeedbackRequest>>(
    request,
    FEEDBACK_BASE(orgId, reviewId),
    account.accessToken
  )
}

async function respondFeedbackRequest(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string,
  requestId: string,
  response: { rating: number; text: string }
): Promise<FeedbackRequest> {
  return apiPatch<FeedbackRequest>(
    request,
    `${FEEDBACK_BASE(orgId, reviewId)}/${requestId}`,
    { status: "SUBMITTED", response },
    account.accessToken
  )
}

async function listRevisions(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  reviewId: string
): Promise<OffsetList<ReviewRevision>> {
  return apiGet<OffsetList<ReviewRevision>>(
    request,
    REVISIONS_BASE(orgId, reviewId),
    account.accessToken
  )
}

async function listMyGoals(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<OffsetList<Goal>> {
  return apiGet<OffsetList<Goal>>(
    request,
    `${GOALS_BASE(orgId)}/my-goals`,
    account.accessToken
  )
}

/** Switch hr_performance on or off through the real module-switch endpoint. */
async function setPerformanceModule(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  enabled: boolean
): Promise<{ status: number; body: ErrorBody }> {
  const res = await request.put(
    `${API_URL}/api${MODULE_SWITCH_BASE(orgId)}/hr_performance`,
    {
      data: { enabled },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  return {
    status: res.status(),
    body: (await res.json().catch(() => ({}))) as ErrorBody,
  }
}

async function getModuleState(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<string | undefined> {
  const data = await apiGet<{ modules: { key: string; state: string }[] }>(
    request,
    MODULE_SWITCH_BASE(orgId),
    account.accessToken
  )
  return data.modules.find((m) => m.key === "hr_performance")?.state
}

/**
 * The second account for a journey: a member with exactly the grants
 * the test names, so the reviewee can read their own review (AC4) and
 * so a member without the grant gets the 403. Returns the member's
 * account.
 */
async function inviteMemberWithGrants(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  grants: { resource: string; action: string }[],
  roleName: string
): Promise<Account> {
  const role = await apiPost<{ id: string }>(
    request,
    `/roles/organizations/${orgId}/roles`,
    {
      name: `${roleName} ${uniqueId().slice(0, 8)}`,
      permissions: grants,
    },
    account.accessToken
  )
  const identifier = `e2e-${roleName.toLowerCase()}-${uniqueId()}@example.com`
  // Register BEFORE inviting: the invitation service's sign-up auto-link
  // has no caller in the sign-up / OTP-verify paths, so an invitation
  // created for an unregistered identifier never gets `invitee_user_id`
  // set and accept-by-id 404s. Inviting an already registered,
  // OTP-verified user resolves them at invite time and sets the link
  // (leave precedent).
  const member = await registerAccount(request, identifier)
  const invitation = await inviteMember(
    request,
    account,
    orgId,
    identifier,
    role.id
  )
  await acceptInvitation(request, member, invitation.id)
  return member
}

/** Invite a member on the built-in Viewer role (no performance grants). */
async function inviteViewer(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  roleName: string
): Promise<Account> {
  const roleId = await getViewerRoleId(request, account, orgId)
  const identifier = `e2e-${roleName.toLowerCase()}-${uniqueId()}@example.com`
  const member = await registerAccount(request, identifier)
  const invitation = await inviteMember(
    request,
    account,
    orgId,
    identifier,
    roleId
  )
  await acceptInvitation(request, member, invitation.id)
  return member
}

/** A fresh page signed in as `account` (the fixture page is the owner). */
async function pageAs(page: Page, account: Account): Promise<Page> {
  const memberPage = await page.context().newPage()
  await memberPage.addInitScript(
    (token) => localStorage.setItem("accessToken", token),
    account.accessToken
  )
  return memberPage
}

/** Attach a full-page screenshot to the test report (CI artifacts). */
async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  })
}

test.describe("hr performance (real browser, real API, real database)", () => {
  test("AC1: weights must total 10000 bps to close", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrPerformance(org.id)

    // The reviewee is a member whose user is linked to the employee
    // row, so the my-goals tab at the end proves the tab renders the
    // caller's own goals (listMyGoals resolves the actor's employee).
    const reviewee = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        { resource: "hr_goal", action: "list" },
        { resource: "hr_goal", action: "read" },
        { resource: "hr_review", action: "list" },
        { resource: "hr_review", action: "read" },
        { resource: "employee", action: "list" },
        { resource: "employee", action: "read" },
      ],
      "Performance-reviewee"
    )
    const employee = await createEmployee(request, account, org.id, {
      userId: reviewee.id,
    })
    await activateEmployee(request, account, org.id, employee.id)
    const employeeName = `${employee.firstNameEn} ${employee.lastNameEn}`

    const cycle = await openCycle(
      request,
      account,
      org.id,
      (await createCycle(request, account, org.id)).id
    )
    const template = await createTemplate(request, account, org.id, cycle.id)
    const review = await createReview(request, account, org.id, {
      cycleId: cycle.id,
      employeeId: employee.id,
      templateId: template.id,
    })
    expect(review.status).toBe("DRAFT")

    // AC1 setup: two goals in the cycle totalling 9000, not 10000.
    // A personal draft goal (no cycle) counts toward no close (D-PERF-5).
    const goalA = await createGoal(request, account, org.id, {
      employeeId: employee.id,
      cycleId: cycle.id,
      weightBps: 6000,
    })
    const goalB = await createGoal(request, account, org.id, {
      employeeId: employee.id,
      cycleId: cycle.id,
      weightBps: 3000,
    })
    const personalDraft = await createGoal(request, account, org.id, {
      employeeId: employee.id,
      weightBps: 1000,
    })
    expect(personalDraft.cycleId).toBeNull()

    await reviewToReviewed(request, account, org.id, review.id)

    // The close refuses: 6000 + 3000 = 9000, and the 1000-bps
    // personal draft does not count.
    const refused = await apiPostExpectError(
      request,
      `${REVIEWS_BASE(org.id)}/${review.id}/close`,
      {},
      account.accessToken
    )
    expect(refused.status).toBe(409)
    expect(refused.code).toBe("HR_REVIEW_WEIGHTS_INCOMPLETE")

    // The same refusal through the UI: the close dialog stays open
    // and the review stays REVIEWED (the dialog's server error is a
    // page-level alert behind the modal — see the file header).
    await page.goto(`/organization/${org.id}/hr/reviews/${review.id}`)
    await expect(
      page.getByRole("heading", { name: employeeName })
    ).toBeVisible()
    await page
      .getByRole("main")
      .getByRole("button", { name: t("actions.close") })
      .click()
    const closeDialog = page.getByRole("alertdialog", {
      name: t("review.close.title"),
    })
    await closeDialog
      .getByRole("button", { name: t("review.close.submitLabel") })
      .click()
    await expect(closeDialog).toBeVisible()
    expect((await getReview(request, account, org.id, review.id)).status).toBe(
      "REVIEWED"
    )
    await closeDialog.getByRole("button", { name: t("actions.cancel") }).click()

    // Fix the weights (3000 → 4000) and the close succeeds.
    await updateGoalWeight(request, account, org.id, goalB.id, 4000)
    await page
      .getByRole("main")
      .getByRole("button", { name: t("actions.close") })
      .click()
    const closeDialogAgain = page.getByRole("alertdialog", {
      name: t("review.close.title"),
    })
    await closeDialogAgain
      .getByRole("button", { name: t("review.close.submitLabel") })
      .click()
    await expect
      .poll(
        async () =>
          (await getReview(request, account, org.id, review.id)).status
      )
      .toBe("CLOSED")
    await expect(
      page.getByText(t("labels.reviewStatuses.CLOSED")).first()
    ).toBeVisible()

    // The goals list shows the fixed weights; the reviewee's my-goals
    // tab shows both cycle goals (the personal draft too — it is
    // theirs, even though it counted toward no close).
    await page.goto(`/organization/${org.id}/hr/goals`)
    await expect(
      page.getByRole("heading", { name: t("list.goals.title") })
    ).toBeVisible()
    await expect(page.getByText(goalA.title)).toBeVisible()
    await expect(page.getByText(goalB.title)).toBeVisible()
    await expect(
      page.locator("tr", { hasText: goalA.title }).getByText("6000", {
        exact: true,
      })
    ).toBeVisible()
    await expect(
      page.locator("tr", { hasText: goalB.title }).getByText("4000", {
        exact: true,
      })
    ).toBeVisible()
    const revieweePage = await pageAs(page, reviewee)
    await revieweePage.goto(`/organization/${org.id}/hr/goals`)
    await revieweePage
      .getByRole("tab", { name: t("list.myGoals.title") })
      .click()
    await expect(revieweePage.getByText(goalA.title)).toBeVisible()
    await expect(revieweePage.getByText(goalB.title)).toBeVisible()
    expect((await listMyGoals(request, reviewee, org.id)).total).toBe(3)
    await snap(revieweePage, testInfo, "performance-my-goals-en-light-desktop")
    await revieweePage.close()

    // Review screenshots (en + ar): the closed review detail.
    for (const variant of [
      { name: "en-light-desktop", locale: "en" },
      { name: "ar-light-desktop", locale: "ar" },
    ] as const) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize({ width: 1280, height: 720 })
      await variantPage.addInitScript(
        ([token, locale]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", "light")
        },
        [account.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/reviews/${review.id}`)
      await expect(
        variantPage.getByRole("heading", { name: employeeName })
      ).toBeVisible()
      await expect(
        variantPage
          .getByText(
            variant.locale === "ar"
              ? tAr("labels.reviewStatuses.CLOSED")
              : t("labels.reviewStatuses.CLOSED")
          )
          .first()
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `performance-review-detail-${variant.name}`
      )
      await variantPage.close()
    }
    // The variant loop leaves i18nextLng=ar in the shared
    // localStorage; reset it so later reloads render in English
    // (the #473 fix-round lesson).
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"))
  })

  test("AC2: a closed cycle refuses edits", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrPerformance(org.id)

    const employee = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, employee.id)
    const employeeName = `${employee.firstNameEn} ${employee.lastNameEn}`

    const cycle = await openCycle(
      request,
      account,
      org.id,
      (await createCycle(request, account, org.id)).id
    )
    const template = await createTemplate(request, account, org.id, cycle.id)
    const review = await createReview(request, account, org.id, {
      cycleId: cycle.id,
      employeeId: employee.id,
      templateId: template.id,
    })
    // One goal carrying the whole 10000, so the review can close.
    await createGoal(request, account, org.id, {
      employeeId: employee.id,
      cycleId: cycle.id,
      weightBps: 10000,
    })
    await reviewToReviewed(request, account, org.id, review.id)

    // D-PERF-4: the cycle refuses to close while its review is open.
    const cycleCloseRefused = await apiPostExpectError(
      request,
      `${CYCLES_BASE(org.id)}/${cycle.id}/close`,
      {},
      account.accessToken
    )
    expect(cycleCloseRefused.status).toBe(409)
    expect(cycleCloseRefused.code).toBe("HR_REVIEW_CYCLE_INVALID_STATE")

    await closeReview(request, account, org.id, review.id)

    // Close the cycle through the UI: reviews page → cycles tab →
    // row click opens the cycle detail in place → Close dialog.
    await page.goto(`/organization/${org.id}/hr/reviews`)
    await expect(
      page.getByRole("heading", { name: t("list.reviews.title") })
    ).toBeVisible()
    await page.getByRole("tab", { name: t("list.reviewCycles.title") }).click()
    await expect(page.getByText(cycle.name)).toBeVisible()
    await page.getByText(cycle.name).click()
    await expect(
      page.getByText(t("labels.reviewCycleStatuses.OPEN")).first()
    ).toBeVisible()
    await page
      .getByRole("main")
      .getByRole("button", { name: t("actions.close") })
      .click()
    const closeDialog = page.getByRole("alertdialog", {
      name: t("reviewCycle.close.title"),
    })
    await closeDialog
      .getByRole("button", { name: t("reviewCycle.close.submitLabel") })
      .click()
    await expect
      .poll(
        async () =>
          (
            await apiGet<ReviewCycle>(
              request,
              `${CYCLES_BASE(org.id)}/${cycle.id}`,
              account.accessToken
            )
          ).status
      )
      .toBe("CLOSED")
    await expect(
      page.getByText(t("labels.reviewCycleStatuses.CLOSED")).first()
    ).toBeVisible()

    // R2: the closed cycle refuses edits — the cycle itself, the
    // review inside it, and a delete of that review.
    const cycleEditRefused = await apiPatchExpectError(
      request,
      `${CYCLES_BASE(org.id)}/${cycle.id}`,
      { name: `E2E Cycle edited ${uniqueId()}` },
      account.accessToken
    )
    expect(cycleEditRefused.status).toBe(409)
    expect(cycleEditRefused.code).toBe("HR_REVIEW_CYCLE_INVALID_STATE")
    const reviewEditRefused = await apiPatchExpectError(
      request,
      `${REVIEWS_BASE(org.id)}/${review.id}`,
      { finalRating: 4 },
      account.accessToken
    )
    expect(reviewEditRefused.status).toBe(409)
    expect(reviewEditRefused.code).toBe("HR_REVIEW_INVALID_STATE")
    const reviewDeleteRefused = await apiDeleteExpectError(
      request,
      `${REVIEWS_BASE(org.id)}/${review.id}`,
      account.accessToken
    )
    expect(reviewDeleteRefused.status).toBe(409)
    expect(reviewDeleteRefused.code).toBe("HR_REVIEW_INVALID_STATE")

    // Corrections are revision entries (D-PERF-8): the list exists and
    // is empty — no insert route exists in S1/S2 yet, so no correction
    // can be written from this journey (see the file header).
    expect(
      (await listRevisions(request, account, org.id, review.id)).total
    ).toBe(0)

    // The calibration grid (D-PERF-12) reads the closed cycle's
    // reviews over listReviews?cycleId= — the closed review shows
    // with its employee and rating.
    await page.getByRole("tab", { name: t("calibration.title") }).click()
    await expect(
      page.getByRole("heading", { name: t("calibration.title") })
    ).toBeVisible()
    await expect(page.getByText(employeeName)).toBeVisible()

    // Review screenshots (en + ar): the closed cycle detail,
    // calibration tab open.
    for (const variant of [
      { name: "en-light-desktop", locale: "en" },
      { name: "ar-light-desktop", locale: "ar" },
    ] as const) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize({ width: 1280, height: 720 })
      await variantPage.addInitScript(
        ([token, locale]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", "light")
        },
        [account.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/reviews`)
      await variantPage
        .getByRole("tab", {
          name:
            variant.locale === "ar"
              ? tAr("list.reviewCycles.title")
              : t("list.reviewCycles.title"),
        })
        .click()
      await variantPage.getByText(cycle.name).click()
      await variantPage
        .getByRole("tab", {
          name:
            variant.locale === "ar"
              ? tAr("calibration.title")
              : t("calibration.title"),
        })
        .click()
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("calibration.title")
              : t("calibration.title"),
        })
      ).toBeVisible()
      await expect(variantPage.getByText(employeeName)).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `performance-cycle-detail-calibration-${variant.name}`
      )
      await variantPage.close()
    }
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"))
  })

  test("AC3: anonymous feedback below the minimum responder count is not shown", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrPerformance(org.id)

    const employee = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, employee.id)
    const employeeName = `${employee.firstNameEn} ${employee.lastNameEn}`

    const cycle = await openCycle(
      request,
      account,
      org.id,
      (await createCycle(request, account, org.id)).id
    )
    const template = await createTemplate(request, account, org.id, cycle.id)
    const review = await createReview(request, account, org.id, {
      cycleId: cycle.id,
      employeeId: employee.id,
      templateId: template.id,
    })
    await moveReview(request, account, org.id, review.id, "IN_PROGRESS")

    // Three respondents, each a member whose user is linked to their
    // employee row so only the respondent can submit (D-PERF-6). Two
    // answer anonymously, one named. The R3 setting is unset (the S1
    // settings port returns null), so anonymous aggregates are not
    // shown at all (D-PERF-7).
    const anonymousTextA = `Anonymous response ${uniqueId()}`
    const anonymousTextB = `Anonymous response ${uniqueId()}`
    const namedText = `Named response ${uniqueId()}`
    const respondents: {
      member: Account
      employee: Employee
      anonymous: boolean
      text: string
    }[] = []
    for (const [index, anonymous, text] of [
      [0, true, anonymousTextA],
      [1, true, anonymousTextB],
      [2, false, namedText],
    ] as const) {
      const member = await inviteViewer(
        request,
        account,
        org.id,
        `Performance-respondent-${index}`
      )
      const respondentEmployee = await createEmployee(
        request,
        account,
        org.id,
        { userId: member.id }
      )
      await activateEmployee(request, account, org.id, respondentEmployee.id)
      respondents.push({
        member,
        employee: respondentEmployee,
        anonymous,
        text,
      })
    }

    const requests = []
    for (const r of respondents) {
      requests.push(
        await createFeedbackRequest(request, account, org.id, review.id, {
          respondentId: r.employee.id,
          isAnonymous: r.anonymous,
        })
      )
    }
    expect(requests).toHaveLength(3)

    // Each respondent submits their own response; a non-respondent
    // cannot submit for them.
    for (const [index, r] of respondents.entries()) {
      await respondFeedbackRequest(
        request,
        r.member,
        org.id,
        review.id,
        requests[index]!.id,
        { rating: 4, text: r.text }
      )
    }
    const nonRespondent = await apiPatchExpectError(
      request,
      `${FEEDBACK_BASE(org.id, review.id)}/${requests[0]!.id}`,
      { status: "SUBMITTED", response: { rating: 1, text: "forged" } },
      account.accessToken
    )
    expect(nonRespondent.status).toBe(403)
    expect(nonRespondent.code).toBe("HR_FEEDBACK_FORBIDDEN")

    // AC3: the two anonymous responses are hidden — neither the
    // aggregate (the response) nor the count is shown — while the
    // named response is shown in full.
    const listed = await listFeedbackRequests(
      request,
      account,
      org.id,
      review.id
    )
    expect(listed.total).toBe(3)
    expect(listed.items.every((i) => i.status === "SUBMITTED")).toBe(true)
    const anonymousRows = listed.items.filter((i) => i.isAnonymous)
    expect(anonymousRows).toHaveLength(2)
    expect(anonymousRows.every((i) => i.response === null)).toBe(true)
    const namedRow = listed.items.find((i) => !i.isAnonymous)
    expect(namedRow?.response?.text).toBe(namedText)
    expect(namedRow?.response?.rating).toBe(4)

    // UI: the review detail shows the three SUBMITTED requests and
    // neither anonymous response text. (The S3 list has no response
    // column, so the named text is absent from the page too — the API
    // assertion above is what proves the named response is shown.)
    await page.goto(`/organization/${org.id}/hr/reviews/${review.id}`)
    await expect(
      page.getByRole("heading", { name: employeeName })
    ).toBeVisible()
    await expect(
      page.getByText(t("list.feedbackRequests.title")).first()
    ).toBeVisible()
    await expect(page.getByText(anonymousTextA)).toHaveCount(0)
    await expect(page.getByText(anonymousTextB)).toHaveCount(0)

    // Review screenshots (en + ar): the review detail with the
    // feedback list.
    for (const variant of [
      { name: "en-light-desktop", locale: "en" },
      { name: "ar-light-desktop", locale: "ar" },
    ] as const) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize({ width: 1280, height: 720 })
      await variantPage.addInitScript(
        ([token, locale]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", "light")
        },
        [account.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/reviews/${review.id}`)
      await expect(
        variantPage.getByRole("heading", { name: employeeName })
      ).toBeVisible()
      await expect(
        variantPage
          .getByText(
            variant.locale === "ar"
              ? tAr("list.feedbackRequests.title")
              : t("list.feedbackRequests.title")
          )
          .first()
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `performance-feedback-list-${variant.name}`
      )
      await variantPage.close()
    }
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"))
  })

  test("AC4: visibility follows the manager chain", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrPerformance(org.id)

    // Two members with read:hr-review: the reviewee (scope_own) and
    // their direct manager (scope_direct_reports, #464). A third
    // member has no performance grants at all. The unrelated
    // grant-holder leg (404) is the last test in this file.
    const reviewGrants = [
      { resource: "hr_review", action: "list" },
      { resource: "hr_review", action: "read" },
      { resource: "employee", action: "list" },
      { resource: "employee", action: "read" },
    ]
    const revieweeMember = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [...reviewGrants, { resource: "hr_scope", action: "scope_own" }],
      "Performance-reviewee"
    )
    const managerMember = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        ...reviewGrants,
        { resource: "hr_scope", action: "scope_direct_reports" },
      ],
      "Performance-manager"
    )
    // Not the Viewer role: it carries default read grants, so a true
    // no-performance-grant actor needs a custom role (permissions
    // must be non-empty, so one harmless employee-list grant).
    const noGrantMember = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [{ resource: "employee", action: "list" }],
      "Performance-nogrant"
    )

    const managerEmployee = await createEmployee(request, account, org.id, {
      userId: managerMember.id,
    })
    await activateEmployee(request, account, org.id, managerEmployee.id)
    const revieweeEmployee = await createEmployee(request, account, org.id, {
      userId: revieweeMember.id,
      managerId: managerEmployee.id,
    })
    await activateEmployee(request, account, org.id, revieweeEmployee.id)
    const employeeName = `${revieweeEmployee.firstNameEn} ${revieweeEmployee.lastNameEn}`

    const cycle = await openCycle(
      request,
      account,
      org.id,
      (await createCycle(request, account, org.id)).id
    )
    const template = await createTemplate(request, account, org.id, cycle.id)
    const review = await createReview(request, account, org.id, {
      cycleId: cycle.id,
      employeeId: revieweeEmployee.id,
      templateId: template.id,
    })

    // The employee sees their own review; the direct manager sees
    // their report's; HR (the owner, read_all) sees all.
    expect(
      (await getReview(request, revieweeMember, org.id, review.id)).id
    ).toBe(review.id)
    expect(
      (await getReview(request, managerMember, org.id, review.id)).id
    ).toBe(review.id)
    expect((await getReview(request, account, org.id, review.id)).id).toBe(
      review.id
    )
    expect(
      (await listReviews(request, revieweeMember, org.id)).items.some(
        (r) => r.id === review.id
      )
    ).toBe(true)
    expect(
      (await listReviews(request, managerMember, org.id)).items.some(
        (r) => r.id === review.id
      )
    ).toBe(true)

    // Without the grant there is no visibility at all (403, not a 404
    // — the 404 leg for a grant-holding non-visible actor is the
    // last test in this file).
    const noGrant = await apiGetExpectError(
      request,
      `${REVIEWS_BASE(org.id)}/${review.id}`,
      noGrantMember.accessToken
    )
    expect(noGrant.status).toBe(403)
    expect(noGrant.code).toBe("ROLE_PERMISSION_DENIED")

    // UI: the reviewee's and the manager's reviews lists both show
    // the review. (The outsider's 404 is the last test in this file.)
    const revieweePage = await pageAs(page, revieweeMember)
    await revieweePage.goto(`/organization/${org.id}/hr/reviews`)
    await expect(
      revieweePage.getByRole("heading", { name: t("list.reviews.title") })
    ).toBeVisible()
    await expect(revieweePage.getByText(employeeName)).toBeVisible()
    const managerPage = await pageAs(page, managerMember)
    await managerPage.goto(`/organization/${org.id}/hr/reviews`)
    await expect(
      managerPage.getByRole("heading", { name: t("list.reviews.title") })
    ).toBeVisible()
    await expect(managerPage.getByText(employeeName)).toBeVisible()

    // Review screenshots (en + ar): the reviews list as the reviewee.
    for (const variant of [
      { name: "en-light-desktop", locale: "en" },
      { name: "ar-light-desktop", locale: "ar" },
    ] as const) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize({ width: 1280, height: 720 })
      await variantPage.addInitScript(
        ([token, locale]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", "light")
        },
        [revieweeMember.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/reviews`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("list.reviews.title")
              : t("list.reviews.title"),
        })
      ).toBeVisible()
      await expect(variantPage.getByText(employeeName)).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `performance-reviews-list-own-${variant.name}`
      )
      await variantPage.close()
    }
    await revieweePage.close()
    await managerPage.close()
    // No trailing locale reset: the owner page never navigated in
    // this journey, so localStorage access is denied on about:blank.
  })

  test("module gate: switch-off refused with blocker codes, then clean switch-off and restore", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrPerformance(org.id)

    const employee = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, employee.id)
    const respondent = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, respondent.id)

    // One of every blocker (D-PERF-11): a DRAFT goal, a DRAFT cycle,
    // a non-CLOSED review, an INVITED feedback request.
    const cycle = await createCycle(request, account, org.id)
    const goal = await createGoal(request, account, org.id, {
      employeeId: employee.id,
      cycleId: cycle.id,
      weightBps: 10000,
    })
    expect(goal.status).toBe("DRAFT")
    const template = await createTemplate(request, account, org.id, cycle.id)
    const review = await createReview(request, account, org.id, {
      cycleId: cycle.id,
      employeeId: employee.id,
      templateId: template.id,
    })
    await moveReview(request, account, org.id, review.id, "IN_PROGRESS")
    const feedback = await createFeedbackRequest(
      request,
      account,
      org.id,
      review.id,
      { respondentId: respondent.id, isAnonymous: true }
    )
    expect(feedback.status).toBe("INVITED")

    // The switch refuses with every blocker code as data — this is
    // the MODULE_FACTS wiring end to end: the switch reads
    // `performanceModuleFacts` (S1 adapter) through the registered
    // `hr_performance` entry in MODULE_FACTS (S4).
    const blocked = await setPerformanceModule(request, account, org.id, false)
    expect(blocked.status).toBe(409)
    expect(blocked.body.code).toBe("MODULE_IN_USE")
    const blockerCodes = (blocked.body.blockers ?? []).map((b) => b.code)
    expect(blockerCodes).toContain("HR_PERFORMANCE_HAS_DRAFT_GOALS")
    expect(blockerCodes).toContain("HR_PERFORMANCE_HAS_OPEN_CYCLES")
    expect(blockerCodes).toContain("HR_PERFORMANCE_HAS_OPEN_REVIEWS")
    expect(blockerCodes).toContain("HR_PERFORMANCE_HAS_PENDING_FEEDBACK")

    // Resolve every blocker: delete the invited request, the open
    // review, the cycle, then the draft goal (each delete is refused
    // in the states the blockers describe, and allowed here).
    await apiDelete(
      request,
      `${FEEDBACK_BASE(org.id, review.id)}/${feedback.id}`,
      account.accessToken
    )
    await apiDelete(
      request,
      `${REVIEWS_BASE(org.id)}/${review.id}`,
      account.accessToken
    )
    await apiDelete(
      request,
      `${CYCLES_BASE(org.id)}/${cycle.id}`,
      account.accessToken
    )
    await apiDelete(
      request,
      `${GOALS_BASE(org.id)}/${goal.id}`,
      account.accessToken
    )

    // The module switches off cleanly — a live module winds down
    // before it reads as off (Q6, same as the onboarding disable
    // journey); the data survives the switch and the re-enable.
    const switchedOff = await setPerformanceModule(
      request,
      account,
      org.id,
      false
    )
    expect(switchedOff.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("winding_down")

    // Disabled behaviour: reads are not gated (the list renders
    // empty), writes are refused, and the sidebar offers no Goals.
    await page.goto(`/organization/${org.id}/hr/goals`)
    await expect(
      page.getByRole("heading", { name: t("list.goals.title") })
    ).toBeVisible()
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", {
        name: t("list.goals.title"),
        exact: true,
      })
    ).toHaveCount(0)
    await expect(page.getByText(t("goal.empty.title")).first()).toBeVisible()
    const refused = await apiPostExpectError(
      request,
      GOALS_BASE(org.id),
      {
        title: `E2E Goal ${uniqueId()}`,
        employeeId: employee.id,
        weightBps: 1000,
      },
      account.accessToken
    )
    expect(refused.status).toBe(403)
    expect(refused.code).toBe("HR_PERFORMANCE_MODULE_DISABLED")

    // Review screenshots (en + ar): the disabled goals page.
    for (const variant of [
      { name: "en-light-desktop", locale: "en" },
      { name: "ar-light-desktop", locale: "ar" },
    ] as const) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize({ width: 1280, height: 720 })
      await variantPage.addInitScript(
        ([token, locale]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", "light")
        },
        [account.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/goals`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("list.goals.title")
              : t("list.goals.title"),
        })
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `performance-goals-disabled-${variant.name}`
      )
      await variantPage.close()
    }
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"))

    // Re-enabling restores the exact prior state: writes work again.
    const switchedOn = await setPerformanceModule(
      request,
      account,
      org.id,
      true
    )
    expect(switchedOn.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("enabled")
    const restored = await createGoal(request, account, org.id, {
      employeeId: employee.id,
      weightBps: 1000,
    })
    expect(restored.status).toBe("DRAFT")
  })

  // AC4, 404 leg (#464 scoped grants): the outsider holds plain
  // read/list with no scope grant and no linked employee row, so the
  // live resolver resolves own-unlinked and the review is scope→404.
  test("AC4: a non-visible actor gets 404", async ({ request, account }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const outsider = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        { resource: "hr_review", action: "list" },
        { resource: "hr_review", action: "read" },
      ],
      "Performance-outsider"
    )
    const employee = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, employee.id)
    const cycle = await openCycle(
      request,
      account,
      org.id,
      (await createCycle(request, account, org.id)).id
    )
    // #1349: a review needs a template (its rating scale) or creation
    // refuses with HR_REVIEW_TEMPLATE_REQUIRED before the 404 leg runs.
    const template = await createTemplate(request, account, org.id, cycle.id)
    const review = await createReview(request, account, org.id, {
      cycleId: cycle.id,
      employeeId: employee.id,
      templateId: template.id,
    })
    const hidden = await apiGetExpectError(
      request,
      `${REVIEWS_BASE(org.id)}/${review.id}`,
      outsider.accessToken
    )
    expect(hidden.status).toBe(404)
    expect(hidden.code).toBe("HR_REVIEW_NOT_FOUND")
  })
})

// #1176: a failed submit shows the module's own copy, so the Arabic UI shows
// Arabic. The variant submits the form untouched, which is how a user meets
// these messages: before #1176 those fields answered with zod's English
// defaults.
const validationVariants = [
  {
    name: "en-light-desktop",
    locale: "en",
    theme: "light",
    viewport: { width: 1280, height: 720 },
  },
  {
    name: "ar-rtl-light-desktop",
    locale: "ar",
    theme: "light",
    viewport: { width: 1280, height: 720 },
  },
  {
    name: "ar-rtl-dark-mobile",
    locale: "ar",
    theme: "dark",
    viewport: { width: 390, height: 844 },
  },
] as const

for (const v of validationVariants) {
  const localeCopy = copyLocale("performance", v.locale)

  test.describe(`hr performance validation, ${v.name}`, () => {
    test("an empty form shows the localized messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await enableHrPerformance(org.id)

      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize(v.viewport)
      await variantPage.addInitScript(
        ([token, locale, theme]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", theme)
        },
        [account.accessToken, v.locale, v.theme]
      )

      await variantPage.goto(`/organization/${org.id}/hr/goals`)
      const createButton = variantPage.getByRole("button", {
        name: localeCopy("actions.create"),
      })
      await expect(createButton).toBeVisible()
      await createButton.click()

      const dialog = variantPage.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await dialog
        .getByRole("button", { name: localeCopy("goal.create.submitLabel") })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.employeeRequired"))
      ).toBeVisible()
      await expect(
        dialog.getByText(localeCopy("validation.titleRequired"))
      ).toBeVisible()
      await snap(variantPage, testInfo, `hr-performance-validation-${v.name}`)
      await variantPage.close()
    })
  })
}
