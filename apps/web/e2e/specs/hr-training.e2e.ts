import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  inviteMember,
  registerAccount,
  uniqueId,
  type Account,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { enableHrTraining } from "../support/hr-modules.ts"

const t = copy("training")
const tAr = copyLocale("training", "ar")

// HR 11 Training and certifications (#475): real browser, real API,
// real database. Each test arranges its own org and enables hr_core +
// hr_training through the e2e-only DB helper (no HTTP endpoint, no
// plan change), so the journeys are order-independent: nothing relies
// on another spec's state, and the module is switched off again only
// in the journey that tests the switch.
//
// The journeys cover the acceptance criteria: AC1 (a session at
// capacity refuses the next enrolment), AC2 (the expiring list is
// computed in the organization time zone), AC3 (reminder runs create
// one in-app reminder per certification + lead time and are
// idempotent), plus the module-gate journey (switch-off refused with
// blocker codes, then a clean switch-off and restore).
//
// AC1 concurrency note: the concurrent-create proof (two creates
// racing for the last seat, exactly one succeeds under the session
// row lock) lives in the server integration test
// (training.int.test.ts). This journey proves the observable half: a
// capacity-1 session enrols the first employee through the UI and
// refuses the second inside the dialog with the session-full message,
// leaving a roster of exactly one.
//
// AC2 time-zone note: `createOrganization` pins the org timezone to
// UTC, so "org today" below is the UTC date and the seed expiry dates
// are relative to it. The boundary case where the org-zone date
// differs from the UTC date is pinned in the integration test
// (Pacific/Auckland); this journey proves the expiring tab, the
// default window, and that already-expired rows are excluded by
// default and flagged EXPIRED when the API is asked to include them
// (the web tab sends neither parameter, so it shows the default).
//
// AC3 lead-time note: no org settings read exists yet, so the
// settings port returns null and the unset default lead times
// [30, 7] days apply (D-TRN-11). A certification expiring in 7 days
// is due both leads; one expiring in 20 days is due only the 30-day
// lead. The manual run endpoint is the trigger until a scheduler
// surface exists; the UI run dialog is that endpoint's surface.
//
// Screenshots: one en + ar pair per acceptance criterion and one for
// the disabled gate state (snap helper, performance precedent — the
// Playwright config only screenshots on failure), named
// training-<criterion>-<org>-<language>-light-desktop so the set is
// attributable to this org and run; the coordinator records the head
// commit beside the inspected set on the PR (screenshot rule).
// No axe leg: the performance template carries none, and this spec
// follows it (attendance owns the axe layout journey).
//
// Error text in dialog alerts: the server's error `message` is the
// English responseMessage when the training i18n namespace is not yet
// registered, and the locale text once `pnpm intl:generate` runs
// (the e2e job builds the server first, which regenerates
// `i18next.ts` from `apps/server/src/api/intl/locales/` — the same
// generator follow-up recruitment, onboarding and performance carry,
// D-PERF-15). The English journey therefore asserts the locale text
// inside the dialog (onboarding precedent), and the refusal codes are
// asserted at the API layer as well.
//
// Training API helpers, kept in this spec until they are needed by a
// second spec (then move them into `support/api.ts`). Paths are the
// server's final routes: the server mounts the training router at
// `/training` and the route files carry the full
// `/organizations/{orgId}/hr/...` paths, so live URLs are
// `/api/training/organizations/{orgId}/hr/training/courses` (etc.).
// The module switch lives on the organization-module router, mounted
// at `/organizationModule`. Route order the routes stage keeps: the
// literal `my-certificates` / `expiring` / `reminders` segments are
// registered BEFORE `/{certificationId}`, and `mandatory-gaps`
// before `/{courseId}` (Hono matches in registration order).
//
// Scope (#464 scoped grants): the live resolver reads the actor's
// `hr_scope` grants; the 404 visibility leg for enrollments and
// certifications is the last test in this file. The journeys above
// run as the owner (scope "all").

const TRAINING_MOUNT = "/training"
const EMPLOYEE_MOUNT = "/employee"
const MODULES_MOUNT = "/organizationModule"

const COURSES_BASE = (orgId: string) =>
  `${TRAINING_MOUNT}/organizations/${orgId}/hr/training/courses`
const SESSIONS_BASE = (orgId: string) =>
  `${TRAINING_MOUNT}/organizations/${orgId}/hr/training/sessions`
const ENROLLMENTS_BASE = (orgId: string) =>
  `${TRAINING_MOUNT}/organizations/${orgId}/hr/training/enrollments`
const CERTIFICATIONS_BASE = (orgId: string) =>
  `${TRAINING_MOUNT}/organizations/${orgId}/hr/certifications`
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

interface OffsetList<T> {
  items: T[]
  total: number
}

interface Employee {
  id: string
  orgId: string
  status: string
  firstNameEn: string
  lastNameEn: string
}

interface Course {
  id: string
  orgId: string
  code: string
  nameEn: string
  status: string
}

interface TrainingSession {
  id: string
  orgId: string
  courseId: string
  titleEn: string | null
  capacity: number
  enrolledCount: number
  status: string
}

interface Enrollment {
  id: string
  orgId: string
  sessionId: string
  employeeId: string
  employeeName: string | null
  status: string
}

interface Certification {
  id: string
  orgId: string
  employeeId: string
  nameEn: string | null
  issuedOn: string
  expiresOn: string | null
  validity: string
}

interface CertificationReminder {
  id: string
  certificationId: string
  leadDays: number
  expiresOn: string
  status: string
}

interface ReminderRun {
  createdCount: number
  skippedCount: number
  leadDays: number[]
}

/**
 * The organization-local calendar date `offsetDays` from today.
 * `createOrganization` pins the org timezone to UTC, so the zone is
 * named here rather than read from the runner's clock: the server
 * computes "today" in `organizations.timezone` (D-TRN-10) and the
 * seed dates must be relative to that same day.
 */
function orgDate(offsetDays: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value)
  const day = new Date(
    Date.UTC(get("year"), get("month") - 1, get("day") + offsetDays)
  )
  return day.toISOString().slice(0, 10)
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  firstNameEn: string
): Promise<Employee> {
  const employee = await apiPost<Employee>(
    request,
    EMPLOYEE_BASE(orgId),
    {
      firstNameEn,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
    },
    account.accessToken
  )
  return apiPatch<Employee>(
    request,
    `${EMPLOYEE_BASE(orgId)}/${employee.id}`,
    { status: "ACTIVE" },
    account.accessToken
  )
}

async function createCourse(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  name: string
): Promise<Course> {
  return apiPost<Course>(
    request,
    COURSES_BASE(orgId),
    {
      code: `E2E-${uniqueId()}`,
      nameEn: name,
      nameAr: name,
      durationMinutes: 60,
    },
    account.accessToken
  )
}

/** A future SCHEDULED session (created DRAFT, then scheduled). */
async function createScheduledSession(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  courseId: string,
  title: string,
  capacity: number
): Promise<TrainingSession> {
  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000)
  const session = await apiPost<TrainingSession>(
    request,
    SESSIONS_BASE(orgId),
    {
      courseId,
      titleEn: title,
      titleAr: title,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      capacity,
    },
    account.accessToken
  )
  expect(session.status).toBe("DRAFT")
  return apiPatch<TrainingSession>(
    request,
    `${SESSIONS_BASE(orgId)}/${session.id}`,
    { status: "SCHEDULED" },
    account.accessToken
  )
}

async function createCertification(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
  name: string,
  expiresInDays: number
): Promise<Certification> {
  return apiPost<Certification>(
    request,
    CERTIFICATIONS_BASE(orgId),
    {
      employeeId,
      nameEn: name,
      nameAr: name,
      issuedOn: orgDate(-365),
      expiresOn: orgDate(expiresInDays),
    },
    account.accessToken
  )
}

async function listEnrollments(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  sessionId: string
): Promise<OffsetList<Enrollment>> {
  return apiGet<OffsetList<Enrollment>>(
    request,
    `${ENROLLMENTS_BASE(orgId)}?sessionId=${sessionId}`,
    account.accessToken
  )
}

async function listReminders(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<OffsetList<CertificationReminder>> {
  return apiGet<OffsetList<CertificationReminder>>(
    request,
    `${CERTIFICATIONS_BASE(orgId)}/reminders`,
    account.accessToken
  )
}

/** Switch hr_training on or off through the real module-switch endpoint. */
async function setTrainingModule(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  enabled: boolean
): Promise<{ status: number; body: ErrorBody }> {
  const res = await request.put(
    `${API_URL}/api${MODULE_SWITCH_BASE(orgId)}/hr_training`,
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
  return data.modules.find((m) => m.key === "hr_training")?.state
}

/**
 * A member with exactly the grants named (the scope-404 outsider).
 * Register BEFORE inviting: the invitation service's sign-up auto-link
 * has no caller in the sign-up / OTP-verify paths, so an invitation
 * created for an unregistered identifier never gets `invitee_user_id`
 * set and accept-by-id 404s (performance precedent).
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

/** Attach a full-page screenshot to the test report (CI artifacts). */
async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  })
}

/**
 * The en + ar screenshot pair for one criterion: a fresh page per
 * locale at desktop size, light theme, signed in as the owner;
 * `prepare` drives the variant page to the state being photographed
 * and asserts its localized copy before the shot. Resets the shared
 * page's locale afterwards (the variant loop leaves i18nextLng=ar in
 * the shared localStorage — the #473 fix-round lesson).
 */
async function snapVariants(
  page: Page,
  testInfo: TestInfo,
  account: Account,
  orgId: string,
  slug: string,
  prepare: (
    variantPage: Page,
    tt: (key: string) => string,
    locale: "en" | "ar"
  ) => Promise<void>
) {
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
    await prepare(
      variantPage,
      variant.locale === "ar" ? tAr : t,
      variant.locale
    )
    await snap(
      variantPage,
      testInfo,
      `training-${slug}-${orgId.slice(0, 8)}-${variant.name}`
    )
    await variantPage.close()
  }
  await page.evaluate(() => localStorage.setItem("i18nextLng", "en"))
}

test.describe("hr training (real browser, real API, real database)", () => {
  test("AC1: a session at capacity refuses the next enrolment", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrTraining(org.id)

    const firstTag = `First${uniqueId()}`
    const secondTag = `Second${uniqueId()}`
    await createEmployee(request, account, org.id, firstTag)
    const second = await createEmployee(request, account, org.id, secondTag)

    const courseName = `E2E Course ${uniqueId()}`
    const course = await createCourse(request, account, org.id, courseName)
    const sessionTitle = `E2E Session ${uniqueId()}`
    const session = await createScheduledSession(
      request,
      account,
      org.id,
      course.id,
      sessionTitle,
      1
    )
    expect(session.capacity).toBe(1)
    expect(session.enrolledCount).toBe(0)

    // The sessions tab shows the one seat, still free.
    await page.goto(`/organization/${org.id}/hr/training`)
    await expect(
      page.getByRole("heading", { name: t("list.courses.title") })
    ).toBeVisible()
    await page.getByRole("tab", { name: t("tabs.training.sessions") }).click()
    await expect(
      page.getByRole("heading", { name: t("list.sessions.title") })
    ).toBeVisible()
    await expect(page.getByText(sessionTitle)).toBeVisible()
    await expect(
      page.getByText(
        t("session.details.seats")
          .replace("{taken}", "0")
          .replace("{capacity}", "1")
      )
    ).toBeVisible()

    // Enrol the first employee through the row action. The session is
    // preset by the row; the employee field is an async combobox, so
    // the employee is picked by name (the popup renders in a portal
    // on document.body, outside the dialog — onboarding precedent).
    const enrollViaUi = async (employeeTag: string) => {
      await page
        .getByRole("button", {
          name: t("table.actionsFor").replace("{name}", sessionTitle),
        })
        .click()
      await page.getByRole("menuitem", { name: t("actions.enroll") }).click()
      const dialog = page.getByRole("dialog", {
        name: t("enrollment.create.title"),
      })
      await expect(dialog).toBeVisible()
      await dialog.getByLabel(t("fields.employeeId.label")).click()
      await page
        .getByRole("option", { name: new RegExp(employeeTag) })
        .first()
        .click()
      await dialog
        .getByRole("button", { name: t("enrollment.create.submitLabel") })
        .click()
      return dialog
    }

    const firstDialog = await enrollViaUi(firstTag)
    await expect(firstDialog).toBeHidden()
    await expect
      .poll(
        async () =>
          (await listEnrollments(request, account, org.id, session.id)).total
      )
      .toBe(1)
    await expect(
      page.getByText(
        t("session.details.seats")
          .replace("{taken}", "1")
          .replace("{capacity}", "1")
      )
    ).toBeVisible()

    // The second enrolment is refused: the session-full message
    // renders INSIDE the dialog, which stays open, and no second
    // enrollment exists afterwards.
    const secondDialog = await enrollViaUi(secondTag)
    await expect(secondDialog.getByRole("alert")).toContainText(
      t("errors.HR_TRAINING_SESSION_FULL")
    )
    await expect(secondDialog).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(secondDialog).toBeHidden()
    expect(
      (await listEnrollments(request, account, org.id, session.id)).total
    ).toBe(1)

    // The same refusal at the API layer carries the code (the
    // concurrent race for the seat is the integration test's proof).
    const refused = await apiPostExpectError(
      request,
      ENROLLMENTS_BASE(org.id),
      { sessionId: session.id, employeeId: second.id },
      account.accessToken
    )
    expect(refused.status).toBe(409)
    expect(refused.code).toBe("HR_TRAINING_SESSION_FULL")

    // The roster (enrollments tab) shows exactly the first employee.
    await page
      .getByRole("tab", { name: t("tabs.training.enrollments") })
      .click()
    await expect(
      page.getByRole("heading", { name: t("list.enrollments.title") })
    ).toBeVisible()
    await expect(page.getByText(new RegExp(firstTag))).toBeVisible()
    await expect(page.getByText(new RegExp(secondTag))).toHaveCount(0)
    await expect(page.locator("tbody tr")).toHaveCount(1)

    // Review screenshots (en + ar): the roster with its one enrolment.
    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "ac1-roster",
      async (variantPage, tt) => {
        await variantPage.goto(`/organization/${org.id}/hr/training`)
        await variantPage
          .getByRole("tab", { name: tt("tabs.training.enrollments") })
          .click()
        await expect(
          variantPage.getByRole("heading", {
            name: tt("list.enrollments.title"),
          })
        ).toBeVisible()
        await expect(variantPage.getByText(new RegExp(firstTag))).toBeVisible()
        await expect(variantPage.locator("tbody tr")).toHaveCount(1)
      }
    )
  })

  test("AC2: the expiring list follows the organization time zone", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrTraining(org.id)

    const employee = await createEmployee(
      request,
      account,
      org.id,
      `Cert${uniqueId()}`
    )

    // Seed relative to org today (UTC for e2e orgs; the differing-zone
    // boundary is pinned in the integration test). The default window
    // is the largest reminder lead time (30 days, boundary inclusive).
    const dueName = `E2E Due ${uniqueId()}`
    const boundaryName = `E2E Boundary ${uniqueId()}`
    const farName = `E2E Far ${uniqueId()}`
    const expiredName = `E2E Expired ${uniqueId()}`
    const revokedName = `E2E Revoked ${uniqueId()}`
    const due = await createCertification(
      request,
      account,
      org.id,
      employee.id,
      dueName,
      7
    )
    expect(due.validity).toBe("EXPIRING")
    expect(due.expiresOn).toBe(orgDate(7))
    await createCertification(
      request,
      account,
      org.id,
      employee.id,
      boundaryName,
      30
    )
    const far = await createCertification(
      request,
      account,
      org.id,
      employee.id,
      farName,
      90
    )
    expect(far.validity).toBe("VALID")
    const expired = await createCertification(
      request,
      account,
      org.id,
      employee.id,
      expiredName,
      -1
    )
    expect(expired.validity).toBe("EXPIRED")
    const revoked = await createCertification(
      request,
      account,
      org.id,
      employee.id,
      revokedName,
      7
    )
    await apiPatch<Certification>(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/${revoked.id}`,
      { revokedAt: new Date().toISOString() },
      account.accessToken
    )

    // API truth: the default expiring list holds the due and boundary
    // certifications only — far, expired and revoked stay out.
    const expiring = await apiGet<OffsetList<Certification>>(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/expiring`,
      account.accessToken
    )
    expect(expiring.items.map((item) => item.nameEn).sort()).toEqual(
      [boundaryName, dueName].sort()
    )
    // Already-expired rows join only when asked, flagged EXPIRED.
    const withExpired = await apiGet<OffsetList<Certification>>(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/expiring?includeExpired=true`,
      account.accessToken
    )
    const expiredRow = withExpired.items.find(
      (item) => item.nameEn === expiredName
    )
    expect(expiredRow?.validity).toBe("EXPIRED")
    expect(withExpired.items.some((item) => item.nameEn === revokedName)).toBe(
      false
    )

    // The expiring tab shows the same default list, badged.
    await page.goto(`/organization/${org.id}/hr/certifications`)
    await expect(
      page.getByRole("heading", { name: t("list.certifications.title") })
    ).toBeVisible()
    await page
      .getByRole("tablist", { name: t("tabs.certifications.aria") })
      .getByRole("tab", { name: t("tabs.certifications.expiring") })
      .click()
    await expect(
      page.getByRole("heading", { name: t("list.expiring.title") })
    ).toBeVisible()
    await expect(page.getByText(dueName)).toBeVisible()
    await expect(page.getByText(boundaryName)).toBeVisible()
    await expect(
      page
        .locator("tr", { hasText: dueName })
        .getByText(t("labels.validities.EXPIRING"))
    ).toBeVisible()
    await expect(page.getByText(farName)).toHaveCount(0)
    await expect(page.getByText(expiredName)).toHaveCount(0)
    await expect(page.getByText(revokedName)).toHaveCount(0)
    await expect(page.locator("tbody tr")).toHaveCount(2)

    // Review screenshots (en + ar): the expiring tab.
    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "ac2-expiring",
      async (variantPage, tt) => {
        await variantPage.goto(`/organization/${org.id}/hr/certifications`)
        await variantPage
          .getByRole("tablist", { name: tt("tabs.certifications.aria") })
          .getByRole("tab", { name: tt("tabs.certifications.expiring") })
          .click()
        await expect(
          variantPage.getByRole("heading", {
            name: tt("list.expiring.title"),
          })
        ).toBeVisible()
        await expect(variantPage.getByText(dueName)).toBeVisible()
        await expect(variantPage.getByText(boundaryName)).toBeVisible()
      }
    )
  })

  test("AC3: reminder runs create one per certification and lead time, idempotently", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrTraining(org.id)

    const employee = await createEmployee(
      request,
      account,
      org.id,
      `Remind${uniqueId()}`
    )

    // Unset lead times are [30, 7] (D-TRN-11): expiring in 7 days is
    // due both leads, expiring in 20 days only the 30-day lead, and
    // an already-expired certification gets none.
    const bothName = `E2E BothLeads ${uniqueId()}`
    const oneName = `E2E OneLead ${uniqueId()}`
    const expiredName = `E2E Expired ${uniqueId()}`
    await createCertification(
      request,
      account,
      org.id,
      employee.id,
      bothName,
      7
    )
    await createCertification(
      request,
      account,
      org.id,
      employee.id,
      oneName,
      20
    )
    await createCertification(
      request,
      account,
      org.id,
      employee.id,
      expiredName,
      -1
    )
    expect((await listReminders(request, account, org.id)).total).toBe(0)

    // Run from the UI: reminders tab, run dialog, created count
    // inside the dialog.
    await page.goto(`/organization/${org.id}/hr/certifications`)
    await expect(
      page.getByRole("heading", { name: t("list.certifications.title") })
    ).toBeVisible()
    await page
      .getByRole("tab", { name: t("tabs.certifications.reminders") })
      .click()
    await expect(
      page.getByRole("heading", { name: t("list.reminders.title") })
    ).toBeVisible()
    await expect(page.getByText(t("reminder.empty.title"))).toBeVisible()

    const runViaUi = async (expectedCreated: number) => {
      await page
        .getByRole("button", { name: t("actions.runReminders") })
        .click()
      const dialog = page.getByRole("dialog", {
        name: t("reminder.run.title"),
      })
      await expect(dialog).toBeVisible()
      await dialog
        .getByRole("button", { name: t("reminder.run.submitLabel") })
        .click()
      await expect(dialog.getByRole("status")).toContainText(
        t("reminder.run.result").replace("{count}", String(expectedCreated))
      )
      await dialog.getByRole("button", { name: t("actions.cancel") }).click()
      await expect(dialog).toBeHidden()
    }

    await runViaUi(3)

    // The reminders tab lists one row per certification + lead time,
    // pending (the in-app list is the delivery, D-TRN-11).
    await expect(page.getByText(bothName).first()).toBeVisible()
    await expect(page.getByText(oneName)).toBeVisible()
    await expect(page.getByText(expiredName)).toHaveCount(0)
    await expect(page.locator("tbody tr")).toHaveCount(3)
    await expect(
      page
        .locator("tr", { hasText: bothName })
        .getByText(t("labels.reminderStatuses.PENDING"))
        .first()
    ).toBeVisible()
    const created = await listReminders(request, account, org.id)
    expect(created.total).toBe(3)
    expect(
      created.items.map((item) => item.leadDays).sort((a, b) => a - b)
    ).toEqual([7, 30, 30])
    expect(created.items.every((item) => item.status === "PENDING")).toBe(true)

    // Re-running creates none new: the dialog says so and the list
    // is unchanged (unique per certification + lead + expiry).
    await runViaUi(0)
    await expect(page.locator("tbody tr")).toHaveCount(3)
    expect((await listReminders(request, account, org.id)).total).toBe(3)

    // The API run agrees: nothing created, every due pair skipped.
    const rerun = await apiPost<ReminderRun>(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/reminders/run`,
      {},
      account.accessToken
    )
    expect(rerun.createdCount).toBe(0)
    expect(rerun.skippedCount).toBe(3)
    expect(rerun.leadDays).toEqual([30, 7])

    // Review screenshots (en + ar): the reminders tab after the runs.
    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "ac3-reminders",
      async (variantPage, tt) => {
        await variantPage.goto(`/organization/${org.id}/hr/certifications`)
        await variantPage
          .getByRole("tab", { name: tt("tabs.certifications.reminders") })
          .click()
        await expect(
          variantPage.getByRole("heading", {
            name: tt("list.reminders.title"),
          })
        ).toBeVisible()
        await expect(variantPage.getByText(bothName).first()).toBeVisible()
        await expect(variantPage.locator("tbody tr")).toHaveCount(3)
      }
    )
  })

  test("module gate: switch-off refused with blocker codes, then clean switch-off and restore", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrTraining(org.id)

    const employee = await createEmployee(
      request,
      account,
      org.id,
      `Gate${uniqueId()}`
    )

    // One of every blocker (D-TRN-12): a future SCHEDULED session, an
    // ENROLLED enrollment on it, and pending certification reminders.
    const courseName = `E2E Gate Course ${uniqueId()}`
    const course = await createCourse(request, account, org.id, courseName)
    const session = await createScheduledSession(
      request,
      account,
      org.id,
      course.id,
      `E2E Gate Session ${uniqueId()}`,
      5
    )
    const enrollment = await apiPost<Enrollment>(
      request,
      ENROLLMENTS_BASE(org.id),
      { sessionId: session.id, employeeId: employee.id },
      account.accessToken
    )
    expect(enrollment.status).toBe("ENROLLED")
    const certification = await createCertification(
      request,
      account,
      org.id,
      employee.id,
      `E2E Gate Cert ${uniqueId()}`,
      7
    )
    const run = await apiPost<ReminderRun>(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/reminders/run`,
      {},
      account.accessToken
    )
    expect(run.createdCount).toBe(2)
    expect((await listReminders(request, account, org.id)).total).toBe(2)

    // The switch refuses with every blocker code as data — this is
    // the MODULE_FACTS wiring end to end: the switch reads
    // `trainingModuleFacts` through the registered `hr_training`
    // entry in MODULE_FACTS.
    const blocked = await setTrainingModule(request, account, org.id, false)
    expect(blocked.status).toBe(409)
    expect(blocked.body.code).toBe("MODULE_IN_USE")
    const blockerCodes = (blocked.body.blockers ?? []).map((b) => b.code)
    expect(blockerCodes).toContain("HR_TRAINING_HAS_FUTURE_SESSIONS")
    expect(blockerCodes).toContain("HR_TRAINING_HAS_ACTIVE_ENROLLMENTS")
    expect(blockerCodes).toContain("HR_TRAINING_HAS_PENDING_REMINDERS")
    expect(await getModuleState(request, account, org.id)).toBe("enabled")

    // Resolve every blocker: cancel the enrollment, cancel the
    // session, revoke the certification (which stops its pending
    // reminders). Closed history never blocks.
    await apiPatch<Enrollment>(
      request,
      `${ENROLLMENTS_BASE(org.id)}/${enrollment.id}`,
      { status: "CANCELLED" },
      account.accessToken
    )
    await apiPatch<TrainingSession>(
      request,
      `${SESSIONS_BASE(org.id)}/${session.id}`,
      { status: "CANCELLED" },
      account.accessToken
    )
    await apiPatch<Certification>(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/${certification.id}`,
      { revokedAt: new Date().toISOString() },
      account.accessToken
    )
    const settled = await listReminders(request, account, org.id)
    expect(settled.items.every((item) => item.status === "CANCELLED")).toBe(
      true
    )

    // The module switches off cleanly — a live module winds down
    // before it reads as off (same as the performance disable
    // journey); disabling deletes nothing.
    const switchedOff = await setTrainingModule(request, account, org.id, false)
    expect(switchedOff.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("winding_down")

    // Disabled behaviour: reads are not gated (the course list still
    // renders its data), writes are refused, and the sidebar offers
    // no Training (the registry sidebar label is the list title).
    await page.goto(`/organization/${org.id}/hr/training`)
    await expect(
      page.getByRole("heading", { name: t("list.courses.title") })
    ).toBeVisible()
    await expect(page.getByText(courseName)).toBeVisible()
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", {
        name: t("list.courses.title"),
        exact: true,
      })
    ).toHaveCount(0)
    const writeRefused = await apiPostExpectError(
      request,
      COURSES_BASE(org.id),
      {
        code: `E2E-${uniqueId()}`,
        nameEn: "E2E Disabled Course",
        nameAr: "E2E Disabled Course",
        durationMinutes: 60,
      },
      account.accessToken
    )
    expect(writeRefused.status).toBe(403)
    expect(writeRefused.code).toBe("HR_TRAINING_MODULE_DISABLED")
    // No reminder firing while the module is off (D-TRN-11).
    const runRefused = await apiPostExpectError(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/reminders/run`,
      {},
      account.accessToken
    )
    expect(runRefused.status).toBe(403)
    expect(runRefused.code).toBe("HR_TRAINING_MODULE_DISABLED")

    // Review screenshots (en + ar): the disabled training page, its
    // data still readable.
    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "gate-disabled",
      async (variantPage, tt) => {
        await variantPage.goto(`/organization/${org.id}/hr/training`)
        await expect(
          variantPage.getByRole("heading", {
            name: tt("list.courses.title"),
          })
        ).toBeVisible()
        await expect(variantPage.getByText(courseName)).toBeVisible()
      }
    )

    // Re-enabling restores the exact prior state: writes work again
    // and the sidebar offers Training.
    const switchedOn = await setTrainingModule(request, account, org.id, true)
    expect(switchedOn.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("enabled")
    const restored = await createCourse(
      request,
      account,
      org.id,
      `E2E Restored Course ${uniqueId()}`
    )
    expect(restored.status).toBe("ACTIVE")
    await page.reload()
    await expect(
      page.getByRole("link", {
        name: t("list.courses.title"),
        exact: true,
      })
    ).toHaveCount(1)
  })

  // Scope visibility, 404 leg (#464 scoped grants): the outsider
  // holds plain read/list with no scope grant and no linked employee
  // row, so the live resolver resolves own-unlinked and both rows
  // are scope→404 (D-TRN-8). The own / direct-reports legs are also
  // fake-covered in the integration test.
  test("scope: a non-visible actor gets 404", async ({ request, account }) => {
    const org = await createOrganization(request, account)
    await enableHrTraining(org.id)
    const outsider = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        { resource: "hr_enrollment", action: "list" },
        { resource: "hr_enrollment", action: "read" },
        { resource: "hr_certification", action: "list" },
        { resource: "hr_certification", action: "read" },
      ],
      "Training-outsider"
    )
    const employee = await createEmployee(
      request,
      account,
      org.id,
      `Scope${uniqueId()}`
    )
    const course = await createCourse(
      request,
      account,
      org.id,
      `E2E Scope Course ${uniqueId()}`
    )
    const session = await createScheduledSession(
      request,
      account,
      org.id,
      course.id,
      `E2E Scope Session ${uniqueId()}`,
      5
    )
    const enrollment = await apiPost<Enrollment>(
      request,
      ENROLLMENTS_BASE(org.id),
      { sessionId: session.id, employeeId: employee.id },
      account.accessToken
    )
    const certification = await createCertification(
      request,
      account,
      org.id,
      employee.id,
      `E2E Scope Cert ${uniqueId()}`,
      90
    )
    const hiddenEnrollment = await apiGetExpectError(
      request,
      `${ENROLLMENTS_BASE(org.id)}/${enrollment.id}`,
      outsider.accessToken
    )
    expect(hiddenEnrollment.status).toBe(404)
    expect(hiddenEnrollment.code).toBe("HR_ENROLLMENT_NOT_FOUND")
    const hiddenCertification = await apiGetExpectError(
      request,
      `${CERTIFICATIONS_BASE(org.id)}/${certification.id}`,
      outsider.accessToken
    )
    expect(hiddenCertification.status).toBe(404)
    expect(hiddenCertification.code).toBe("HR_CERTIFICATION_NOT_FOUND")
  })
})

// #1176: the validation a failed submit shows comes from the module's locale
// files, so the Arabic UI shows Arabic. Each variant submits an empty
// certification form, which is the commonest way a user meets these messages:
// the two combobox ids are required, and the issued date has to be a date.
// Before #1176 those fields answered with zod's own English defaults.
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
  const localeCopy = copyLocale("training", v.locale)

  test.describe(`hr training validation, ${v.name}`, () => {
    test("an empty certification form shows the localized messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await enableHrTraining(org.id)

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

      await variantPage.goto(`/organization/${org.id}/hr/certifications`)
      await expect(
        variantPage.getByRole("heading", {
          name: localeCopy("list.certifications.title"),
        })
      ).toBeVisible()
      await variantPage
        .getByRole("button", { name: localeCopy("actions.create") })
        .click()

      const dialog = variantPage.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await dialog
        .getByRole("button", {
          name: localeCopy("certification.create.submitLabel"),
        })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.employeeRequired"))
      ).toBeVisible()
      await expect(
        dialog.getByText(localeCopy("validation.dateFormat"))
      ).toBeVisible()
      await snap(variantPage, testInfo, `hr-training-validation-${v.name}`)
      await variantPage.close()
    })
  })
}
