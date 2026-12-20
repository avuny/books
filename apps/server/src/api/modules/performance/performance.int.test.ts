import { describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { Hono } from "hono"
import type { MiddlewareHandler } from "hono"
import type { User } from "@avuny/db"
import type {
  FeedbackRequestDto,
  FeedbackRequestOffsetListResponse,
  GoalDto,
  GoalOffsetListResponse,
  MyGoalsResponse,
  ReviewCycleDto,
  ReviewCycleOffsetListResponse,
  ReviewDto,
  ReviewOffsetListResponse,
  ReviewRevisionOffsetListResponse,
  ReviewTemplateDto,
  ReviewTemplateOffsetListResponse,
} from "@avuny/contracts/performance"
import { PerformanceErrorCode } from "@avuny/contracts/performance"
import { createPerformanceRoutes } from "./hono-routes/index.js"
import { createGoalService } from "./goal.service.js"
import { createReviewCycleService } from "./review-cycle.service.js"
import { createReviewService } from "./review.service.js"
import {
  createFakePerformanceDeps,
  makeFeedbackRequestRow,
  makeGoalRow,
  makeReviewCycleRow,
  makeReviewRevisionRow,
  makeReviewRow,
  makeReviewTemplateRow,
  type FakePerformanceDeps,
} from "./testing.js"
import {
  ApiClient,
  expectFailure,
  expectOk,
  type ApiResponse,
} from "../../test-support/api-client.js"

/**
 * Route integration test (HR 10, #474). Unlike the recruitment int test,
 * which runs the real app against the test database, this test mounts
 * `createPerformanceRoutes` on a bare Hono app with services built on the
 * S1 fakes (testing.ts): the fake repositories, permission checker, module
 * gate, employee/settings/scope ports and clock. The shape follows the
 * onboarding int test — authentication / authorization / entitlement
 * describes, then one describe per resource, `expectOk` / `expectFailure`
 * assertions and the same ApiClient harness — but every arrange step is
 * in-memory, so no test database is needed and the permission / scope /
 * module states are directly controllable (including the R3 anonymous
 * aggregate and the respondent-identity feedback flow).
 *
 * Mount point mirrors production (routes.ts: basePath /api +
 * app.route("/performance", performanceRoutes)): the router is mounted at
 * /api/performance and the ApiClient prepends /api.
 *
 * Seeded rows always carry real UUID ids: the fake repositories generate
 * sequential ids on insert (goal-2, review-2, ...), and the route param
 * schemas require UUIDs, so a flow test never chains an insert-generated
 * id into a path param — creates are asserted on their own 201, and
 * get/update/delete/action tests seed their rows.
 *
 * Failure assertions use status + error code only, never the message:
 * the server-intl `performance` namespace is not registered yet
 * (D-PERF-15), so the message is the raw key until that lands.
 */

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

/** The stub auth: the Bearer token IS the user id; no token is a 401. */
const stubRequireAuth: MiddlewareHandler = async (c, next) => {
  const header = c.req.header("authorization")
  const token =
    header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined
  if (!token) {
    return c.json(
      {
        success: false,
        code: "UNAUTHORIZED",
        message: "Unauthorized",
        type: "domain",
      },
      401
    )
  }
  c.set("user", { id: token } as User)
  await next()
}

interface Harness {
  api: ApiClient
  anonymous: ApiClient
  fake: FakePerformanceDeps
  orgId: string
  actorId: string
}

function buildHarness(
  initial: Parameters<typeof createFakePerformanceDeps>[0] = {},
  actorId: string = randomUUID()
): Harness {
  const fake = createFakePerformanceDeps(initial)
  fake.permissions.setAllow(true)
  const app = new Hono()
  app.route(
    "/api/performance",
    createPerformanceRoutes({
      goals: createGoalService(fake.deps),
      cycles: createReviewCycleService(fake.deps),
      reviews: createReviewService(fake.deps),
      requireAuth: stubRequireAuth,
    })
  )
  const orgId = randomUUID()
  return {
    api: ApiClient.create(app).withToken(actorId),
    anonymous: ApiClient.create(app),
    fake,
    orgId,
    actorId,
  }
}

/** Seeded rows default to org-1; re-point every seeded row at the harness org. */
function own(t: Harness): void {
  for (const rows of [
    t.fake.goalRepository.rows,
    t.fake.cycleRepository.rows,
    t.fake.templateRepository.rows,
    t.fake.reviewRepository.rows,
    t.fake.feedbackRepository.rows,
    t.fake.revisionRepository.rows,
  ]) {
    for (const row of rows.values()) row.orgId = t.orgId
  }
}

/** 204 carries no body, so expectOk (which needs a success envelope) cannot assert it. */
function expectNoContent(res: ApiResponse<unknown>): void {
  if (res.status !== 204 || res.body !== undefined) {
    throw new Error(
      `Expected 204 with an empty body, got ${res.status} ${JSON.stringify(res.body)}`
    )
  }
}

/** Register an employee in the fake employee port (default ACTIVE, named). */
function addEmployee(
  t: Harness,
  id: string,
  options: {
    userId?: string | null
    status?: "DRAFT" | "ACTIVE" | "SUSPENDED" | "ON_LEAVE" | "TERMINATED"
    firstNameEn?: string
    lastNameEn?: string
  } = {}
): void {
  t.fake.employee.addEmployee({
    id,
    orgId: t.orgId,
    status: options.status ?? "ACTIVE",
    userId: options.userId ?? null,
    firstNameEn: options.firstNameEn ?? "Ada",
    lastNameEn: options.lastNameEn ?? "Lovelace",
  })
}

function goalsBase(orgId: string): string {
  return `/performance/organizations/${orgId}/hr/goals`
}
function goalBase(orgId: string, goalId: string): string {
  return `${goalsBase(orgId)}/${goalId}`
}
function myGoalsBase(orgId: string): string {
  return `${goalsBase(orgId)}/my-goals`
}
function cyclesBase(orgId: string): string {
  return `/performance/organizations/${orgId}/hr/reviews/cycles`
}
function cycleBase(orgId: string, cycleId: string): string {
  return `${cyclesBase(orgId)}/${cycleId}`
}
function templatesBase(orgId: string, cycleId: string): string {
  return `${cycleBase(orgId, cycleId)}/templates`
}
function templateBase(orgId: string, cycleId: string, templateId: string): string {
  return `${templatesBase(orgId, cycleId)}/${templateId}`
}
function reviewsBase(orgId: string): string {
  return `/performance/organizations/${orgId}/hr/reviews`
}
function reviewBase(orgId: string, reviewId: string): string {
  return `${reviewsBase(orgId)}/${reviewId}`
}
function revisionsBase(orgId: string, reviewId: string): string {
  return `${reviewBase(orgId, reviewId)}/revisions`
}
function feedbackBase(orgId: string, reviewId: string): string {
  return `${reviewBase(orgId, reviewId)}/feedback`
}
function feedbackRequestBase(
  orgId: string,
  reviewId: string,
  requestId: string
): string {
  return `${feedbackBase(orgId, reviewId)}/${requestId}`
}

const SECTIONS = [
  { key: "impact", title: "Impact", description: null, sortOrder: 0 },
]
const RATING_SCALE = {
  min: 1,
  max: 5,
  labels: [{ value: 1, label: "Needs improvement" }],
}
const SNAPSHOT_SECTIONS = [
  { key: "impact", title: "Impact", text: null, rating: null },
]

describe("performance routes (integration)", { timeout: 120_000 }, () => {
  /* ------------------------------------------------------------- Authentication */
  describe("authentication", () => {
    it("rejects every performance route without a token", async () => {
      const t = buildHarness()
      const goals = goalsBase(ZERO_ORG)
      const cycles = cyclesBase(ZERO_ORG)
      const reviews = reviewsBase(ZERO_ORG)
      const id = randomUUID()
      const templates = `${cycles}/${id}/templates`
      const feedback = `${reviews}/${id}/feedback`

      expectFailure(await t.anonymous.get(goals), 401)
      expectFailure(await t.anonymous.post(goals, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${goals}/my-goals`), 401)
      expectFailure(await t.anonymous.get(`${goals}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${goals}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${goals}/${id}`), 401)

      expectFailure(await t.anonymous.get(cycles), 401)
      expectFailure(await t.anonymous.post(cycles, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${cycles}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${cycles}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${cycles}/${id}`), 401)
      expectFailure(await t.anonymous.post(`${cycles}/${id}/close`), 401)

      expectFailure(await t.anonymous.get(templates), 401)
      expectFailure(await t.anonymous.post(templates, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${templates}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${templates}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${templates}/${id}`), 401)

      expectFailure(await t.anonymous.get(reviews), 401)
      expectFailure(await t.anonymous.post(reviews, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${reviews}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${reviews}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${reviews}/${id}`), 401)
      expectFailure(await t.anonymous.post(`${reviews}/${id}/close`), 401)
      expectFailure(await t.anonymous.get(`${reviews}/${id}/revisions`), 401)

      expectFailure(await t.anonymous.get(feedback), 401)
      expectFailure(await t.anonymous.post(feedback, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${feedback}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${feedback}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${feedback}/${id}`), 401)
    })
  })

  /* -------------------------------------------------------------- Authorization */
  describe("authorization", () => {
    it("rejects reads and writes without the grant, permission before the module gate", async () => {
      const t = buildHarness()
      t.fake.permissions.setAllow(false)
      t.fake.modules.setState("hr_performance", "disabled")

      // Permission is checked before the module gate: the denial is
      // ROLE_PERMISSION_DENIED even while the module is disabled.
      expectFailure(
        await t.api.get(goalsBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.post(goalsBase(t.orgId), {
          json: { employeeId: randomUUID(), title: "X", weightBps: 1000 },
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(cyclesBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId: randomUUID(), employeeId: randomUUID() },
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(feedbackBase(t.orgId, randomUUID())),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })
  })

  /* ----------------------------------------------------------------- Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_performance is disabled but leaves reads open", async () => {
      const t = buildHarness()
      t.fake.modules.setState("hr_performance", "disabled")

      expectFailure(
        await t.api.post(goalsBase(t.orgId), {
          json: { employeeId: randomUUID(), title: "New goal", weightBps: 1000 },
        }),
        403,
        PerformanceErrorCode.HR_PERFORMANCE_MODULE_DISABLED
      )
      expectFailure(
        await t.api.post(cyclesBase(t.orgId), {
          json: {
            name: "H1 2026",
            periodStart: "2026-01-01",
            periodEnd: "2026-06-30",
          },
        }),
        403,
        PerformanceErrorCode.HR_PERFORMANCE_MODULE_DISABLED
      )
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId: randomUUID(), employeeId: randomUUID() },
        }),
        403,
        PerformanceErrorCode.HR_PERFORMANCE_MODULE_DISABLED
      )
      expectFailure(
        await t.api.patch(goalBase(t.orgId, randomUUID()), {
          json: { title: "Renamed" },
        }),
        403,
        PerformanceErrorCode.HR_PERFORMANCE_MODULE_DISABLED
      )
      expectFailure(
        await t.api.delete(goalBase(t.orgId, randomUUID())),
        403,
        PerformanceErrorCode.HR_PERFORMANCE_MODULE_DISABLED
      )

      const goals = await expectOk(
        await t.api.get<GoalOffsetListResponse>(goalsBase(t.orgId)),
        200
      )
      expect(goals).toMatchObject({ total: 0, items: [] })
      const cycles = await expectOk(
        await t.api.get<ReviewCycleOffsetListResponse>(cyclesBase(t.orgId)),
        200
      )
      expect(cycles).toMatchObject({ total: 0, items: [] })
      const reviews = await expectOk(
        await t.api.get<ReviewOffsetListResponse>(reviewsBase(t.orgId)),
        200
      )
      expect(reviews).toMatchObject({ total: 0, items: [] })
      const myGoals = await expectOk(
        await t.api.get<MyGoalsResponse>(myGoalsBase(t.orgId)),
        200
      )
      expect(myGoals).toMatchObject({ total: 0, items: [] })
    })
  })

  /* ---------------------------------------------------------------------- Goals */
  describe("goals", () => {
    it("creates a goal and refuses an empty body with 422", async () => {
      const t = buildHarness()
      const employeeId = randomUUID()
      addEmployee(t, employeeId)

      const created = await expectOk(
        await t.api.post<GoalDto>(goalsBase(t.orgId), {
          json: {
            employeeId,
            title: "Ship the onboarding flow",
            weightBps: 5000,
          },
        }),
        201
      )
      expect(created).toMatchObject({
        employeeId,
        employeeName: "Ada Lovelace",
        cycleId: null,
        title: "Ship the onboarding flow",
        weightBps: 5000,
        progress: 0,
        status: "DRAFT",
      })

      expectFailure(await t.api.post(goalsBase(t.orgId), { json: {} }), 422)
    })

    it("refuses a goal for an unknown employee, an unknown cycle and a closed cycle", async () => {
      const closedCycleId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: closedCycleId, status: "CLOSED" })],
      })
      own(t)
      const employeeId = randomUUID()
      addEmployee(t, employeeId)

      expectFailure(
        await t.api.post(goalsBase(t.orgId), {
          json: { employeeId: randomUUID(), title: "X", weightBps: 1000 },
        }),
        404,
        PerformanceErrorCode.HR_GOAL_EMPLOYEE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(goalsBase(t.orgId), {
          json: {
            employeeId,
            cycleId: randomUUID(),
            title: "X",
            weightBps: 1000,
          },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(goalsBase(t.orgId), {
          json: {
            employeeId,
            cycleId: closedCycleId,
            title: "X",
            weightBps: 1000,
          },
        }),
        409,
        PerformanceErrorCode.HR_GOAL_INVALID_STATE
      )
    })

    it("lists, gets and updates a seeded goal, and 404s an unknown one", async () => {
      const goalId = randomUUID()
      const employeeId = randomUUID()
      const t = buildHarness({
        goals: [
          makeGoalRow({
            id: goalId,
            employeeId,
            title: "Seeded goal",
            status: "DRAFT",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      const list = await expectOk(
        await t.api.get<GoalOffsetListResponse>(goalsBase(t.orgId)),
        200
      )
      expect(list.total).toBe(1)
      expect(list.items[0]).toMatchObject({
        id: goalId,
        employeeName: "Ada Lovelace",
      })

      const fetched = await expectOk(
        await t.api.get<GoalDto>(goalBase(t.orgId, goalId)),
        200
      )
      expect(fetched.title).toBe("Seeded goal")

      const updated = await expectOk(
        await t.api.patch<GoalDto>(goalBase(t.orgId, goalId), {
          json: { title: "Renamed goal", progress: 40, status: "ACTIVE" },
        }),
        200
      )
      expect(updated).toMatchObject({
        title: "Renamed goal",
        progress: 40,
        status: "ACTIVE",
      })

      const byStatus = await expectOk(
        await t.api.get<GoalOffsetListResponse>(goalsBase(t.orgId), {
          query: { status: "ACTIVE" },
        }),
        200
      )
      expect(byStatus.total).toBe(1)
      const noMatch = await expectOk(
        await t.api.get<GoalOffsetListResponse>(goalsBase(t.orgId), {
          query: { status: "COMPLETED" },
        }),
        200
      )
      expect(noMatch.total).toBe(0)

      expectFailure(
        await t.api.get(goalBase(t.orgId, randomUUID())),
        404,
        PerformanceErrorCode.HR_GOAL_NOT_FOUND
      )
      expectFailure(
        await t.api.patch(goalBase(t.orgId, randomUUID()), {
          json: { title: "X" },
        }),
        404,
        PerformanceErrorCode.HR_GOAL_NOT_FOUND
      )
      // A non-UUID goal id fails param validation, it is not a 404.
      expectFailure(await t.api.get(`${goalsBase(t.orgId)}/not-a-uuid`), 422)
    })

    it("my-goals returns the caller's own goals and is not captured as a goal id", async () => {
      const mineId = randomUUID()
      const employeeId = randomUUID()
      const otherEmployeeId = randomUUID()
      const t = buildHarness({
        goals: [
          makeGoalRow({ id: mineId, employeeId, title: "My goal" }),
          makeGoalRow({
            id: randomUUID(),
            employeeId: otherEmployeeId,
            title: "Someone else's goal",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId, { userId: t.actorId })
      addEmployee(t, otherEmployeeId)
      // The live resolver (#464) supplies the linked employee id; a
      // present resolver is authoritative, with no user-id fallback.
      t.fake.scope.employeeId = employeeId

      // Registered before /{goalId}: this is the my-goals list (200 with
      // items), not a goal lookup for the id "my-goals".
      const myGoals = await expectOk(
        await t.api.get<MyGoalsResponse>(myGoalsBase(t.orgId)),
        200
      )
      expect(myGoals.total).toBe(1)
      expect(myGoals.items[0]).toMatchObject({
        id: mineId,
        title: "My goal",
      })

      // An actor with no linked employee row gets an empty page, not a 403.
      // The fake resolver ignores the actor (#464), so arrange the
      // stranger's own-unlinked resolution explicitly: own scope with
      // no linked employee row.
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = null
      const stranger = await expectOk(
        await t.api
          .withToken(randomUUID())
          .get<MyGoalsResponse>(myGoalsBase(t.orgId)),
        200
      )
      expect(stranger).toMatchObject({ total: 0, items: [] })

      // A denied own scope (#464) suppresses the linked row in the
      // resolver; employeeId null must not fall back to the user link.
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = null
      const denied = await expectOk(
        await t.api.get<MyGoalsResponse>(myGoalsBase(t.orgId)),
        200
      )
      expect(denied).toMatchObject({ total: 0, items: [] })
    })

    it("refuses bad goal transitions, edits in a closed cycle and non-draft deletes", async () => {
      const completedId = randomUUID()
      const closedCycleId = randomUUID()
      const inClosedCycleId = randomUUID()
      const activeId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: closedCycleId, status: "CLOSED" })],
        goals: [
          makeGoalRow({ id: completedId, status: "COMPLETED" }),
          makeGoalRow({ id: inClosedCycleId, cycleId: closedCycleId }),
          makeGoalRow({ id: activeId, status: "ACTIVE" }),
        ],
      })
      own(t)

      expectFailure(
        await t.api.patch(goalBase(t.orgId, completedId), {
          json: { status: "ACTIVE" },
        }),
        409,
        PerformanceErrorCode.HR_GOAL_INVALID_STATE
      )
      // A goal in a CLOSED cycle is read-only (R2).
      expectFailure(
        await t.api.patch(goalBase(t.orgId, inClosedCycleId), {
          json: { title: "Renamed" },
        }),
        409,
        PerformanceErrorCode.HR_GOAL_INVALID_STATE
      )
      expectFailure(
        await t.api.delete(goalBase(t.orgId, inClosedCycleId)),
        409,
        PerformanceErrorCode.HR_GOAL_INVALID_STATE
      )
      // Delete is DRAFT only.
      expectFailure(
        await t.api.delete(goalBase(t.orgId, activeId)),
        409,
        PerformanceErrorCode.HR_GOAL_INVALID_STATE
      )
    })

    it("deletes a draft goal", async () => {
      const goalId = randomUUID()
      const t = buildHarness({ goals: [makeGoalRow({ id: goalId })] })
      own(t)

      expectNoContent(await t.api.delete(goalBase(t.orgId, goalId)))
      expectFailure(
        await t.api.get(goalBase(t.orgId, goalId)),
        404,
        PerformanceErrorCode.HR_GOAL_NOT_FOUND
      )
    })
  })

  /* -------------------------------------------------------------- Review cycles */
  describe("review cycles", () => {
    it("creates a cycle and refuses an empty body with 422", async () => {
      const t = buildHarness()

      const created = await expectOk(
        await t.api.post<ReviewCycleDto>(cyclesBase(t.orgId), {
          json: {
            name: "H1 2026",
            periodStart: "2026-01-01",
            periodEnd: "2026-06-30",
          },
        }),
        201
      )
      expect(created).toMatchObject({
        name: "H1 2026",
        status: "DRAFT",
        templateId: null,
        reviewCount: 0,
      })
      // #1351: date columns come back as plain YYYY-MM-DD strings,
      // never ISO timestamps the edit form cannot display.
      expect(created.periodStart).toBe("2026-01-01")
      expect(created.periodEnd).toBe("2026-06-30")

      expectFailure(await t.api.post(cyclesBase(t.orgId), { json: {} }), 422)
      expectFailure(
        await t.api.post(cyclesBase(t.orgId), {
          json: {
            name: "Backwards",
            periodStart: "2026-06-30",
            periodEnd: "2026-01-01",
          },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE
      )
      expectFailure(
        await t.api.post(cyclesBase(t.orgId), {
          json: {
            name: "H2 2026",
            periodStart: "2026-07-01",
            periodEnd: "2026-12-31",
            templateId: randomUUID(),
          },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND
      )
    })

    it("lists, gets and updates a seeded cycle, and 404s an unknown one", async () => {
      const cycleId = randomUUID()
      const t = buildHarness({
        cycles: [
          makeReviewCycleRow({
            id: cycleId,
            name: "Seeded cycle",
            // #1351: the driver returns Date objects for date()
            // columns despite the string row type.
            periodStart: new Date(
              "2026-01-01T00:00:00.000Z"
            ) as unknown as string,
            periodEnd: new Date(
              "2026-06-30T00:00:00.000Z"
            ) as unknown as string,
          }),
        ],
      })
      own(t)

      const list = await expectOk(
        await t.api.get<ReviewCycleOffsetListResponse>(cyclesBase(t.orgId)),
        200
      )
      expect(list.total).toBe(1)
      expect(list.items[0]).toMatchObject({ id: cycleId, reviewCount: 0 })

      const fetched = await expectOk(
        await t.api.get<ReviewCycleDto>(cycleBase(t.orgId, cycleId)),
        200
      )
      expect(fetched.name).toBe("Seeded cycle")
      expect(fetched.periodStart).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(fetched.periodEnd).toMatch(/^\d{4}-\d{2}-\d{2}$/)

      const opened = await expectOk(
        await t.api.patch<ReviewCycleDto>(cycleBase(t.orgId, cycleId), {
          json: { name: "H1 2026 (open)", status: "OPEN" },
        }),
        200
      )
      expect(opened).toMatchObject({ name: "H1 2026 (open)", status: "OPEN" })

      // CLOSED is never a PATCH target: close is POST-only (D-PERF-4/17).
      expectFailure(
        await t.api.patch(cycleBase(t.orgId, cycleId), {
          json: { status: "CLOSED" },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE
      )
      expectFailure(
        await t.api.get(cycleBase(t.orgId, randomUUID())),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
      expectFailure(
        await t.api.patch(cycleBase(t.orgId, randomUUID()), {
          json: { name: "X" },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
    })

    it("closes an open cycle only when every review is closed", async () => {
      const draftCycleId = randomUUID()
      const openWithReviewId = randomUUID()
      const openCleanId = randomUUID()
      const employeeId = randomUUID()
      const t = buildHarness({
        cycles: [
          makeReviewCycleRow({ id: draftCycleId, status: "DRAFT" }),
          makeReviewCycleRow({ id: openWithReviewId, status: "OPEN" }),
          makeReviewCycleRow({ id: openCleanId, status: "OPEN" }),
        ],
        reviews: [
          makeReviewRow({
            id: randomUUID(),
            cycleId: openWithReviewId,
            employeeId,
            status: "IN_PROGRESS",
          }),
          makeReviewRow({
            id: randomUUID(),
            cycleId: openCleanId,
            employeeId,
            status: "CLOSED",
          }),
        ],
      })
      own(t)

      // Close moves OPEN -> CLOSED only.
      expectFailure(
        await t.api.post(`${cycleBase(t.orgId, draftCycleId)}/close`),
        409,
        PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE
      )
      // All its reviews must be CLOSED first (D-PERF-4).
      expectFailure(
        await t.api.post(`${cycleBase(t.orgId, openWithReviewId)}/close`),
        409,
        PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE
      )

      const closed = await expectOk(
        await t.api.post<ReviewCycleDto>(
          `${cycleBase(t.orgId, openCleanId)}/close`
        ),
        200
      )
      expect(closed).toMatchObject({ id: openCleanId, status: "CLOSED" })

      // A CLOSED cycle is read-only (R2): no edits, no delete.
      expectFailure(
        await t.api.patch(cycleBase(t.orgId, openCleanId), {
          json: { name: "Renamed" },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE
      )
      expectFailure(
        await t.api.delete(cycleBase(t.orgId, openCleanId)),
        409,
        PerformanceErrorCode.HR_REVIEW_CYCLE_INVALID_STATE
      )
    })

    it("deletes a cycle without reviews and refuses one with reviews", async () => {
      const emptyCycleId = randomUUID()
      const busyCycleId = randomUUID()
      const t = buildHarness({
        cycles: [
          makeReviewCycleRow({ id: emptyCycleId }),
          makeReviewCycleRow({ id: busyCycleId }),
        ],
        reviews: [
          makeReviewRow({ id: randomUUID(), cycleId: busyCycleId }),
        ],
      })
      own(t)

      expectFailure(
        await t.api.delete(cycleBase(t.orgId, busyCycleId)),
        409,
        PerformanceErrorCode.HR_REVIEW_CYCLE_REFERENCED
      )
      expectNoContent(await t.api.delete(cycleBase(t.orgId, emptyCycleId)))
      expectFailure(
        await t.api.get(cycleBase(t.orgId, emptyCycleId)),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------ Review templates */
  describe("review templates", () => {
    it("creates a template under its cycle and refuses an empty body with 422", async () => {
      const cycleId = randomUUID()
      const closedCycleId = randomUUID()
      const t = buildHarness({
        cycles: [
          makeReviewCycleRow({ id: cycleId }),
          makeReviewCycleRow({ id: closedCycleId, status: "CLOSED" }),
        ],
      })
      own(t)

      const created = await expectOk(
        await t.api.post<ReviewTemplateDto>(templatesBase(t.orgId, cycleId), {
          json: {
            name: "Annual review",
            sections: SECTIONS,
            ratingScale: RATING_SCALE,
          },
        }),
        201
      )
      expect(created).toMatchObject({
        cycleId,
        name: "Annual review",
        isActive: true,
      })
      expect(created.sections).toEqual(SECTIONS)

      expectFailure(
        await t.api.post(templatesBase(t.orgId, cycleId), { json: {} }),
        422
      )
      expectFailure(
        await t.api.post(templatesBase(t.orgId, randomUUID()), {
          json: {
            name: "Annual review",
            sections: SECTIONS,
            ratingScale: RATING_SCALE,
          },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(templatesBase(t.orgId, closedCycleId), {
          json: {
            name: "Annual review",
            sections: SECTIONS,
            ratingScale: RATING_SCALE,
          },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE
      )
    })

    it("lists, gets, updates and deletes a seeded template, and 404s unknown rows", async () => {
      const cycleId = randomUUID()
      const templateId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: cycleId })],
        templates: [
          makeReviewTemplateRow({ id: templateId, cycleId, name: "Seeded" }),
        ],
      })
      own(t)

      const list = await expectOk(
        await t.api.get<ReviewTemplateOffsetListResponse>(
          templatesBase(t.orgId, cycleId)
        ),
        200
      )
      expect(list.total).toBe(1)
      expect(list.items[0]).toMatchObject({ id: templateId, name: "Seeded" })

      const fetched = await expectOk(
        await t.api.get<ReviewTemplateDto>(
          templateBase(t.orgId, cycleId, templateId)
        ),
        200
      )
      expect(fetched.name).toBe("Seeded")

      const updated = await expectOk(
        await t.api.patch<ReviewTemplateDto>(
          templateBase(t.orgId, cycleId, templateId),
          { json: { name: "Seeded v2", isActive: false } }
        ),
        200
      )
      expect(updated).toMatchObject({ name: "Seeded v2", isActive: false })

      expectFailure(
        await t.api.get(templateBase(t.orgId, randomUUID(), templateId)),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
      expectFailure(
        await t.api.get(templateBase(t.orgId, cycleId, randomUUID())),
        404,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND
      )

      expectNoContent(
        await t.api.delete(templateBase(t.orgId, cycleId, templateId))
      )
      expectFailure(
        await t.api.get(templateBase(t.orgId, cycleId, templateId)),
        404,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND
      )
    })

    it("refuses template edits in a closed cycle and delete with reviews", async () => {
      const closedCycleId = randomUUID()
      const closedTemplateId = randomUUID()
      const cycleId = randomUUID()
      const usedTemplateId = randomUUID()
      const t = buildHarness({
        cycles: [
          makeReviewCycleRow({ id: closedCycleId, status: "CLOSED" }),
          makeReviewCycleRow({ id: cycleId }),
        ],
        templates: [
          makeReviewTemplateRow({ id: closedTemplateId, cycleId: closedCycleId }),
          makeReviewTemplateRow({ id: usedTemplateId, cycleId }),
        ],
        reviews: [
          makeReviewRow({
            id: randomUUID(),
            cycleId,
            templateId: usedTemplateId,
          }),
        ],
      })
      own(t)

      expectFailure(
        await t.api.patch(
          templateBase(t.orgId, closedCycleId, closedTemplateId),
          { json: { name: "Renamed" } }
        ),
        409,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE
      )
      expectFailure(
        await t.api.delete(
          templateBase(t.orgId, closedCycleId, closedTemplateId)
        ),
        409,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE
      )
      // A template a review snapshotted from keeps its provenance.
      expectFailure(
        await t.api.delete(templateBase(t.orgId, cycleId, usedTemplateId)),
        409,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_INVALID_STATE
      )
    })
  })

  /* -------------------------------------------------------------------- Reviews */
  describe("reviews", () => {
    it("creates a review and snapshots the template, and refuses an empty body with 422", async () => {
      const cycleId = randomUUID()
      const closedCycleId = randomUUID()
      const templateId = randomUUID()
      const inactiveTemplateId = randomUUID()
      const employeeId = randomUUID()
      const draftEmployeeId = randomUUID()
      const t = buildHarness({
        cycles: [
          makeReviewCycleRow({ id: cycleId, status: "OPEN" }),
          makeReviewCycleRow({ id: closedCycleId, status: "CLOSED" }),
        ],
        templates: [
          makeReviewTemplateRow({ id: templateId, cycleId }),
          makeReviewTemplateRow({
            id: inactiveTemplateId,
            cycleId,
            isActive: false,
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)
      addEmployee(t, draftEmployeeId, { status: "DRAFT" })

      const created = await expectOk(
        await t.api.post<ReviewDto>(reviewsBase(t.orgId), {
          json: { cycleId, employeeId, templateId },
        }),
        201
      )
      expect(created).toMatchObject({
        cycleId,
        employeeId,
        employeeName: "Ada Lovelace",
        templateId,
        status: "DRAFT",
        finalRating: null,
      })
      // The template's sections and rating scale are snapshotted into
      // the review row: later template edits never rewrite it.
      expect(created.selfSections).toEqual(SNAPSHOT_SECTIONS)
      expect(created.managerSections).toEqual(SNAPSHOT_SECTIONS)
      expect(created.ratingScale).toEqual(RATING_SCALE)

      expectFailure(await t.api.post(reviewsBase(t.orgId), { json: {} }), 422)
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId: randomUUID(), employeeId },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId, employeeId: randomUUID() },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_EMPLOYEE_NOT_FOUND
      )
      // A review may start only for an ACTIVE employee (D-PERF-10).
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId, employeeId: draftEmployeeId },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId, employeeId, templateId: randomUUID() },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId, employeeId, templateId: inactiveTemplateId },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId: closedCycleId, employeeId },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      // #1349: the cycle has templates but none set as its own, and
      // none was supplied — creation refuses with the remedy named
      // instead of producing an unrateable review.
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId, employeeId },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_REQUIRED
      )
    })

    it("refuses a rating on a legacy scale-less review naming the missing template (#1349)", async () => {
      const cycleId = randomUUID()
      const reviewId = randomUUID()
      const employeeId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: cycleId, status: "OPEN" })],
        reviews: [
          makeReviewRow({
            id: reviewId,
            cycleId,
            employeeId,
            status: "DRAFT",
            ratingScale: null,
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      expectFailure(
        await t.api.patch(reviewBase(t.orgId, reviewId), {
          json: { finalRating: 4, status: "IN_PROGRESS" },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_TEMPLATE_REQUIRED
      )
      // The same status move without a rating still succeeds.
      const moved = await expectOk(
        await t.api.patch<ReviewDto>(reviewBase(t.orgId, reviewId), {
          json: { status: "IN_PROGRESS" },
        }),
        200
      )
      expect(moved.status).toBe("IN_PROGRESS")
    })

    it("lists, gets and updates a seeded review, and 404s an unknown one", async () => {
      const cycleId = randomUUID()
      const reviewId = randomUUID()
      const employeeId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: cycleId, status: "OPEN" })],
        reviews: [
          makeReviewRow({
            id: reviewId,
            cycleId,
            employeeId,
            status: "DRAFT",
            selfSections: SNAPSHOT_SECTIONS,
            managerSections: SNAPSHOT_SECTIONS,
            ratingScale: RATING_SCALE,
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      const list = await expectOk(
        await t.api.get<ReviewOffsetListResponse>(reviewsBase(t.orgId)),
        200
      )
      expect(list.total).toBe(1)
      expect(list.items[0]).toMatchObject({
        id: reviewId,
        employeeName: "Ada Lovelace",
      })

      const fetched = await expectOk(
        await t.api.get<ReviewDto>(reviewBase(t.orgId, reviewId)),
        200
      )
      expect(fetched.status).toBe("DRAFT")

      // A bad transition and a PATCH to CLOSED both refuse: close is
      // POST-only (D-PERF-4/17).
      expectFailure(
        await t.api.patch(reviewBase(t.orgId, reviewId), {
          json: { status: "REVIEWED" },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(reviewBase(t.orgId, reviewId), {
          json: { status: "CLOSED" },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      // Section keys must come from the snapshot; ratings from the scale.
      expectFailure(
        await t.api.patch(reviewBase(t.orgId, reviewId), {
          json: {
            selfSections: [
              { key: "unknown", title: "Unknown", text: null, rating: null },
            ],
          },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(reviewBase(t.orgId, reviewId), {
          json: {
            selfSections: [
              { key: "impact", title: "Impact", text: null, rating: 9 },
            ],
          },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )

      const inProgress = await expectOk(
        await t.api.patch<ReviewDto>(reviewBase(t.orgId, reviewId), {
          json: {
            status: "IN_PROGRESS",
            selfSections: [
              { key: "impact", title: "Impact", text: "Shipped", rating: 4 },
            ],
          },
        }),
        200
      )
      expect(inProgress.status).toBe("IN_PROGRESS")
      expect(inProgress.selfSections).toEqual([
        { key: "impact", title: "Impact", text: "Shipped", rating: 4 },
      ])

      for (const status of ["SUBMITTED", "REVIEWED"] as const) {
        const moved = await expectOk(
          await t.api.patch<ReviewDto>(reviewBase(t.orgId, reviewId), {
            json: { status },
          }),
          200
        )
        expect(moved.status).toBe(status)
      }

      expectFailure(
        await t.api.get(reviewBase(t.orgId, randomUUID())),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )
      expectFailure(
        await t.api.patch(reviewBase(t.orgId, randomUUID()), {
          json: { status: "IN_PROGRESS" },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )
    })

    it("closes a reviewed review only when the cycle goals total 10000 bps", async () => {
      const cycleId = randomUUID()
      const reviewId = randomUUID()
      const draftReviewId = randomUUID()
      const employeeId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: cycleId, status: "OPEN" })],
        reviews: [
          makeReviewRow({
            id: reviewId,
            cycleId,
            employeeId,
            status: "REVIEWED",
          }),
          makeReviewRow({
            id: draftReviewId,
            cycleId,
            employeeId,
            status: "DRAFT",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      // Close moves REVIEWED -> CLOSED only.
      expectFailure(
        await t.api.post(`${reviewBase(t.orgId, draftReviewId)}/close`),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      // R1: no goals in the cycle yet, so the weights do not total 10000.
      expectFailure(
        await t.api.post(`${reviewBase(t.orgId, reviewId)}/close`),
        409,
        PerformanceErrorCode.HR_REVIEW_WEIGHTS_INCOMPLETE
      )

      await expectOk(
        await t.api.post<GoalDto>(goalsBase(t.orgId), {
          json: { employeeId, cycleId, title: "First", weightBps: 6000 },
        }),
        201
      )
      expectFailure(
        await t.api.post(`${reviewBase(t.orgId, reviewId)}/close`),
        409,
        PerformanceErrorCode.HR_REVIEW_WEIGHTS_INCOMPLETE
      )

      await expectOk(
        await t.api.post<GoalDto>(goalsBase(t.orgId), {
          json: { employeeId, cycleId, title: "Second", weightBps: 4000 },
        }),
        201
      )
      const closed = await expectOk(
        await t.api.post<ReviewDto>(`${reviewBase(t.orgId, reviewId)}/close`),
        200
      )
      expect(closed).toMatchObject({ id: reviewId, status: "CLOSED" })
      expect(closed.closedAt).not.toBeNull()

      // A CLOSED review is read-only (R2) and cannot be deleted
      // (D-PERF-2); corrections are revision entries.
      expectFailure(
        await t.api.patch(reviewBase(t.orgId, reviewId), {
          json: { finalRating: 5 },
        }),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
      expectFailure(
        await t.api.delete(reviewBase(t.orgId, reviewId)),
        409,
        PerformanceErrorCode.HR_REVIEW_INVALID_STATE
      )
    })

    it("deletes a draft review", async () => {
      const reviewId = randomUUID()
      const t = buildHarness({
        reviews: [makeReviewRow({ id: reviewId, status: "DRAFT" })],
      })
      own(t)

      expectNoContent(await t.api.delete(reviewBase(t.orgId, reviewId)))
      expectFailure(
        await t.api.get(reviewBase(t.orgId, reviewId)),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------------- Feedback */
  describe("feedback requests", () => {
    it("creates a feedback request on an in-progress review", async () => {
      const reviewId = randomUUID()
      const draftReviewId = randomUUID()
      const respondentId = randomUUID()
      const t = buildHarness({
        reviews: [
          makeReviewRow({ id: reviewId, status: "IN_PROGRESS" }),
          makeReviewRow({ id: draftReviewId, status: "DRAFT" }),
        ],
      })
      own(t)
      addEmployee(t, respondentId, {
        firstNameEn: "Grace",
        lastNameEn: "Hopper",
      })

      const created = await expectOk(
        await t.api.post<FeedbackRequestDto>(feedbackBase(t.orgId, reviewId), {
          json: { respondentId },
        }),
        201
      )
      expect(created).toMatchObject({
        reviewId,
        respondentId,
        respondentName: "Grace Hopper",
        // Anonymous unless the request says otherwise (D-PERF-20).
        isAnonymous: true,
        status: "INVITED",
        response: null,
      })

      expectFailure(
        await t.api.post(feedbackBase(t.orgId, reviewId), { json: {} }),
        422
      )
      // Feedback is created while the review is IN_PROGRESS (D-PERF-6).
      expectFailure(
        await t.api.post(feedbackBase(t.orgId, draftReviewId), {
          json: { respondentId },
        }),
        409,
        PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE
      )
      expectFailure(
        await t.api.post(feedbackBase(t.orgId, randomUUID()), {
          json: { respondentId },
        }),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )
      expectFailure(
        await t.api.post(feedbackBase(t.orgId, reviewId), {
          json: { respondentId: randomUUID() },
        }),
        404,
        PerformanceErrorCode.HR_FEEDBACK_EMPLOYEE_NOT_FOUND
      )
    })

    it("lists and gets seeded feedback requests, and 404s unknown rows", async () => {
      const reviewId = randomUUID()
      const requestId = randomUUID()
      const respondentId = randomUUID()
      const t = buildHarness({
        reviews: [makeReviewRow({ id: reviewId, status: "IN_PROGRESS" })],
        feedback: [
          makeFeedbackRequestRow({ id: requestId, reviewId, respondentId }),
          makeFeedbackRequestRow({
            id: randomUUID(),
            reviewId,
            respondentId,
            status: "SUBMITTED",
          }),
        ],
      })
      own(t)
      addEmployee(t, respondentId, {
        firstNameEn: "Grace",
        lastNameEn: "Hopper",
      })

      const list = await expectOk(
        await t.api.get<FeedbackRequestOffsetListResponse>(
          feedbackBase(t.orgId, reviewId)
        ),
        200
      )
      expect(list.total).toBe(2)

      const fetched = await expectOk(
        await t.api.get<FeedbackRequestDto>(
          feedbackRequestBase(t.orgId, reviewId, requestId)
        ),
        200
      )
      expect(fetched).toMatchObject({
        id: requestId,
        respondentName: "Grace Hopper",
        status: "INVITED",
      })

      expectFailure(
        await t.api.get(feedbackRequestBase(t.orgId, reviewId, randomUUID())),
        404,
        PerformanceErrorCode.HR_FEEDBACK_NOT_FOUND
      )
      expectFailure(
        await t.api.get(feedbackBase(t.orgId, randomUUID())),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )
      expectFailure(
        await t.api.get(
          feedbackRequestBase(t.orgId, randomUUID(), requestId)
        ),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )
    })

    it("only the respondent submits, by identity and not by permission key", async () => {
      const reviewId = randomUUID()
      const requestId = randomUUID()
      const respondentId = randomUUID()
      const respondentUserId = randomUUID()
      const t = buildHarness({
        reviews: [makeReviewRow({ id: reviewId, status: "IN_PROGRESS" })],
        feedback: [
          makeFeedbackRequestRow({
            id: requestId,
            reviewId,
            respondentId,
            isAnonymous: false,
          }),
        ],
      })
      own(t)
      addEmployee(t, respondentId, { userId: respondentUserId })
      const url = feedbackRequestBase(t.orgId, reviewId, requestId)
      const respondBody = {
        status: "SUBMITTED",
        response: { text: "Strong delivery", rating: 5 },
      }

      // The default actor holds every permission key but is not the
      // respondent: responding is authorised by identity (D-PERF-6).
      expectFailure(
        await t.api.patch(url, { json: respondBody }),
        403,
        PerformanceErrorCode.HR_FEEDBACK_FORBIDDEN
      )

      const respondent = t.api.withToken(respondentUserId)
      const submitted = await expectOk(
        await respondent.patch<FeedbackRequestDto>(url, { json: respondBody }),
        200
      )
      expect(submitted).toMatchObject({ status: "SUBMITTED" })
      expect(submitted.response).toEqual({
        text: "Strong delivery",
        rating: 5,
      })
      expect(submitted.submittedAt).not.toBeNull()

      // A submitted response is history: no second submit.
      expectFailure(
        await respondent.patch(url, { json: respondBody }),
        409,
        PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE
      )

      // The respondent reads their own invitation without read:hr-review;
      // a stranger without the key is refused.
      t.fake.permissions.setAllow(false)
      const ownRead = await expectOk(
        await respondent.get<FeedbackRequestDto>(url),
        200
      )
      expect(ownRead.id).toBe(requestId)
      expectFailure(
        await t.api.get(url),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })

    it("non-respond edits need the update key", async () => {
      const reviewId = randomUUID()
      const requestId = randomUUID()
      const t = buildHarness({
        reviews: [makeReviewRow({ id: reviewId, status: "IN_PROGRESS" })],
        feedback: [
          makeFeedbackRequestRow({
            id: requestId,
            reviewId,
            isAnonymous: true,
          }),
        ],
      })
      own(t)
      const url = feedbackRequestBase(t.orgId, reviewId, requestId)

      const edited = await expectOk(
        await t.api.patch<FeedbackRequestDto>(url, {
          json: { isAnonymous: false },
        }),
        200
      )
      expect(edited.isAnonymous).toBe(false)

      t.fake.permissions.setAllow(false)
      expectFailure(
        await t.api.patch(url, { json: { isAnonymous: true } }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })

    it("refuses respond on a closed review and in a closed cycle, and delete of a submitted request", async () => {
      const closedReviewId = randomUUID()
      const closedRequestId = randomUUID()
      const closedCycleId = randomUUID()
      const cycleReviewId = randomUUID()
      const cycleRequestId = randomUUID()
      const submittedRequestId = randomUUID()
      const invitedRequestId = randomUUID()
      const respondentId = randomUUID()
      const respondentUserId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: closedCycleId, status: "CLOSED" })],
        reviews: [
          makeReviewRow({ id: closedReviewId, status: "CLOSED" }),
          makeReviewRow({
            id: cycleReviewId,
            cycleId: closedCycleId,
            status: "IN_PROGRESS",
          }),
        ],
        feedback: [
          makeFeedbackRequestRow({
            id: closedRequestId,
            reviewId: closedReviewId,
            respondentId,
          }),
          makeFeedbackRequestRow({
            id: cycleRequestId,
            reviewId: cycleReviewId,
            respondentId,
          }),
          makeFeedbackRequestRow({
            id: submittedRequestId,
            reviewId: cycleReviewId,
            respondentId,
            status: "SUBMITTED",
          }),
          makeFeedbackRequestRow({
            id: invitedRequestId,
            reviewId: cycleReviewId,
            respondentId,
          }),
        ],
      })
      own(t)
      addEmployee(t, respondentId, { userId: respondentUserId })
      const respondent = t.api.withToken(respondentUserId)
      const respondBody = { status: "SUBMITTED", response: { text: "Late" } }

      expectFailure(
        await respondent.patch(
          feedbackRequestBase(t.orgId, closedReviewId, closedRequestId),
          { json: respondBody }
        ),
        409,
        PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE
      )
      // A CLOSED cycle is read-only (R2): no response lands in it.
      expectFailure(
        await respondent.patch(
          feedbackRequestBase(t.orgId, cycleReviewId, cycleRequestId),
          { json: respondBody }
        ),
        409,
        PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE
      )
      // Delete is INVITED only: a submitted response is history.
      expectFailure(
        await t.api.delete(
          feedbackRequestBase(t.orgId, cycleReviewId, submittedRequestId)
        ),
        409,
        PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE
      )
      expectNoContent(
        await t.api.delete(
          feedbackRequestBase(t.orgId, cycleReviewId, invitedRequestId)
        )
      )
    })

    it("hides anonymous responses below the minimum responder count", async () => {
      const reviewId = randomUUID()
      const requestId = randomUUID()
      const t = buildHarness({
        reviews: [makeReviewRow({ id: reviewId, status: "IN_PROGRESS" })],
        feedback: [
          makeFeedbackRequestRow({
            id: requestId,
            reviewId,
            isAnonymous: true,
            status: "SUBMITTED",
            response: { text: "Anonymous note", rating: 4 },
          }),
        ],
      })
      own(t)
      const url = feedbackRequestBase(t.orgId, reviewId, requestId)

      // R3 (D-PERF-7): the setting is unset, so the aggregate is not
      // shown at all — neither the response nor a count.
      const hidden = await expectOk(
        await t.api.get<FeedbackRequestDto>(url),
        200
      )
      expect(hidden.response).toBeNull()

      t.fake.settings.setMinResponders(1)
      const shown = await expectOk(
        await t.api.get<FeedbackRequestDto>(url),
        200
      )
      expect(shown.response).toEqual({ text: "Anonymous note", rating: 4 })
    })
  })

  /* ------------------------------------------------------------------ Revisions */
  describe("review revisions", () => {
    it("lists revision entries for a review and 404s an unknown review", async () => {
      const reviewId = randomUUID()
      const emptyReviewId = randomUUID()
      const t = buildHarness({
        reviews: [
          makeReviewRow({ id: reviewId, status: "CLOSED" }),
          makeReviewRow({ id: emptyReviewId, status: "DRAFT" }),
        ],
        revisions: [
          makeReviewRevisionRow({ id: randomUUID(), reviewId }),
          makeReviewRevisionRow({
            id: randomUUID(),
            reviewId,
            changedField: "manager_sections",
            oldValue: null,
            newValue: "impact: 4",
            reason: "Calibration correction",
          }),
        ],
      })
      own(t)

      const list = await expectOk(
        await t.api.get<ReviewRevisionOffsetListResponse>(
          revisionsBase(t.orgId, reviewId)
        ),
        200
      )
      expect(list.total).toBe(2)
      expect(list.items.map((r) => r.changedField).sort()).toEqual([
        "final_rating",
        "manager_sections",
      ])

      const empty = await expectOk(
        await t.api.get<ReviewRevisionOffsetListResponse>(
          revisionsBase(t.orgId, emptyReviewId)
        ),
        200
      )
      expect(empty).toMatchObject({ total: 0, items: [] })

      expectFailure(
        await t.api.get(revisionsBase(t.orgId, randomUUID())),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )

      t.fake.permissions.setAllow(false)
      expectFailure(
        await t.api.get(revisionsBase(t.orgId, reviewId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })
  })

  /* ----------------------------------------------------- Scope and tenant isolation */
  describe("scope and tenant isolation", () => {
    it("scope narrows goal and review reads to empty pages and 404s", async () => {
      const employeeA = randomUUID()
      const employeeB = randomUUID()
      const goalB = randomUUID()
      const reviewB = randomUUID()
      const t = buildHarness({
        goals: [
          makeGoalRow({ id: randomUUID(), employeeId: employeeA }),
          makeGoalRow({ id: goalB, employeeId: employeeB }),
        ],
        reviews: [
          makeReviewRow({ id: randomUUID(), employeeId: employeeA }),
          makeReviewRow({ id: reviewB, employeeId: employeeB }),
        ],
      })
      own(t)
      addEmployee(t, employeeA)
      addEmployee(t, employeeB)
      // Own scope (D-PERF-9): the actor sees only employee A's rows.
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = employeeA

      const goals = await expectOk(
        await t.api.get<GoalOffsetListResponse>(goalsBase(t.orgId)),
        200
      )
      expect(goals.total).toBe(1)
      // Asking for another employee's goals is an empty page, not a 403
      // that leaks whether rows exist.
      const otherGoals = await expectOk(
        await t.api.get<GoalOffsetListResponse>(goalsBase(t.orgId), {
          query: { employeeId: employeeB },
        }),
        200
      )
      expect(otherGoals).toMatchObject({ total: 0, items: [] })
      expectFailure(
        await t.api.get(goalBase(t.orgId, goalB)),
        404,
        PerformanceErrorCode.HR_GOAL_NOT_FOUND
      )

      const reviews = await expectOk(
        await t.api.get<ReviewOffsetListResponse>(reviewsBase(t.orgId)),
        200
      )
      expect(reviews.total).toBe(1)
      const otherReviews = await expectOk(
        await t.api.get<ReviewOffsetListResponse>(reviewsBase(t.orgId), {
          query: { employeeId: employeeB },
        }),
        200
      )
      expect(otherReviews).toMatchObject({ total: 0, items: [] })
      // R4 visibility refuses with scope->404, not a masked DTO.
      expectFailure(
        await t.api.get(reviewBase(t.orgId, reviewB)),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )

      // read_all:hr-review (HR) sees every review regardless of scope.
      t.fake.permissions.allow("read_all:hr-review")
      const allReviews = await expectOk(
        await t.api.get<ReviewOffsetListResponse>(reviewsBase(t.orgId)),
        200
      )
      expect(allReviews.total).toBe(2)
      const fetchedB = await expectOk(
        await t.api.get<ReviewDto>(reviewBase(t.orgId, reviewB)),
        200
      )
      expect(fetchedB.id).toBe(reviewB)
    })

    it("scope refuses creating goals and reviews for employees outside it", async () => {
      const employeeA = randomUUID()
      const employeeB = randomUUID()
      const cycleId = randomUUID()
      const t = buildHarness({
        cycles: [makeReviewCycleRow({ id: cycleId, status: "OPEN" })],
      })
      own(t)
      addEmployee(t, employeeA)
      addEmployee(t, employeeB)
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = employeeA

      // There is no row yet to answer 404 for, so a create outside the
      // actor's scope is a 403 scope denial.
      expectFailure(
        await t.api.post(goalsBase(t.orgId), {
          json: { employeeId: employeeB, title: "X", weightBps: 1000 },
        }),
        403,
        PerformanceErrorCode.HR_GOAL_FORBIDDEN
      )
      expectFailure(
        await t.api.post(reviewsBase(t.orgId), {
          json: { cycleId, employeeId: employeeB },
        }),
        403,
        PerformanceErrorCode.HR_REVIEW_FORBIDDEN
      )
    })

    it("another organization's rows are invisible", async () => {
      const goalId = randomUUID()
      const cycleId = randomUUID()
      const reviewId = randomUUID()
      const otherOrg = randomUUID()
      const t = buildHarness({
        goals: [makeGoalRow({ id: goalId, orgId: otherOrg })],
        cycles: [makeReviewCycleRow({ id: cycleId, orgId: otherOrg })],
        reviews: [makeReviewRow({ id: reviewId, orgId: otherOrg })],
      })
      // Deliberately no own(t): the seeded rows belong to another org.

      expectFailure(
        await t.api.get(goalBase(t.orgId, goalId)),
        404,
        PerformanceErrorCode.HR_GOAL_NOT_FOUND
      )
      expectFailure(
        await t.api.get(cycleBase(t.orgId, cycleId)),
        404,
        PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND
      )
      expectFailure(
        await t.api.get(reviewBase(t.orgId, reviewId)),
        404,
        PerformanceErrorCode.HR_REVIEW_NOT_FOUND
      )

      const goals = await expectOk(
        await t.api.get<GoalOffsetListResponse>(goalsBase(t.orgId)),
        200
      )
      expect(goals.total).toBe(0)
      const reviews = await expectOk(
        await t.api.get<ReviewOffsetListResponse>(reviewsBase(t.orgId)),
        200
      )
      expect(reviews.total).toBe(0)
    })
  })
})
