import { describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { Hono } from "hono"
import type { MiddlewareHandler } from "hono"
import type { Tx, User } from "@avuny/db"
import type {
  CertificationDto,
  CertificationOffsetListResponse,
  CertificationRemindersResponse,
  CourseDto,
  CourseOffsetListResponse,
  EnrollmentDto,
  EnrollmentOffsetListResponse,
  ExpiringCertificationsResponse,
  MandatoryTrainingGapsResponse,
  MyCertificationsResponse,
  RunCertificationRemindersResponse,
  TrainingSessionDto,
  TrainingSessionOffsetListResponse,
} from "@avuny/contracts/training"
import { TrainingErrorCode } from "@avuny/contracts/training"
import { createTrainingRoutes } from "./hono-routes/index.js"
import { createCourseService } from "./course.service.js"
import { createTrainingSessionService } from "./session.service.js"
import { createEnrollmentService } from "./enrollment.service.js"
import { createCertificationService } from "./certification.service.js"
import { canDisableTraining } from "./training.can-disable.js"
import { ATTACHMENT_TARGETS } from "../attachment/attachment.targets.js"
import {
  createFakeTrainingDeps,
  makeCertificationReminderRow,
  makeCertificationRow,
  makeCourseRow,
  makeEnrollmentRow,
  makeTrainingSessionRow,
  type FakeTrainingDeps,
} from "./testing.js"
import {
  ApiClient,
  expectFailure,
  expectOk,
  type ApiResponse,
} from "../../test-support/api-client.js"

/**
 * Route integration test (HR 11, #475). Shape follows the performance
 * int test: `createTrainingRoutes` mounted on a bare Hono app with
 * services built on the testing.ts fakes (fake repositories,
 * permission checker, module gate, employee/organization/settings/
 * scope ports and clock), so permission / scope / module / timezone
 * states are directly controllable and no test database is needed.
 * Authentication / authorization / entitlement describes first, then
 * one describe per resource plus the AC1/AC2/AC3 acceptance legs.
 *
 * Mount point mirrors production (routes.ts: basePath /api +
 * app.route("/training", trainingRoutes)): the router is mounted at
 * /api/training and the ApiClient prepends /api.
 *
 * Seeded rows always carry real UUID ids: the fake repositories
 * generate sequential ids on insert (course-2, enrollment-2, ...),
 * and the route param schemas require UUIDs, so a flow test never
 * chains an insert-generated id into a path param — creates are
 * asserted on their own 201, and get/update/delete tests seed rows.
 *
 * AC1 note: the fake enrollment repository's transaction does not
 * serialise, so the harness wraps it in a queue that models the
 * production session-row lock (`for no key update`, D-TRN-5). The
 * concurrent test therefore proves the service's capacity logic
 * under serialised transactions; the database lock itself is only
 * exercised against a real database (named in the stage log).
 *
 * Failure assertions use status + error code only, never the
 * message: the server-intl `training` namespace registration follows
 * the D-PERF-15 ruling, so the message may be the raw key.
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
  fake: FakeTrainingDeps
  orgId: string
  actorId: string
}

function buildHarness(
  initial: Parameters<typeof createFakeTrainingDeps>[0] = {},
  actorId: string = randomUUID()
): Harness {
  const fake = createFakeTrainingDeps(initial)
  fake.permissions.setAllow(true)
  // Serialise enrollment transactions: models the session row lock
  // the production repository takes inside the capacity transaction
  // (see the AC1 note in the header).
  const enrollments = fake.deps.enrollments
  const rawTransaction = enrollments.transaction.bind(enrollments)
  let queue: Promise<unknown> = Promise.resolve()
  enrollments.transaction = <T>(fn: (tx: Tx) => Promise<T>) => {
    const run = queue.then(() => rawTransaction(fn))
    queue = run.catch(() => undefined)
    return run
  }
  const app = new Hono()
  app.route(
    "/api/training",
    createTrainingRoutes({
      courses: createCourseService(fake.deps),
      sessions: createTrainingSessionService(fake.deps),
      enrollments: createEnrollmentService(fake.deps),
      certifications: createCertificationService(fake.deps),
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
    t.fake.courseRepository.rows,
    t.fake.sessionRepository.rows,
    t.fake.enrollmentRepository.rows,
    t.fake.certificationRepository.rows,
    t.fake.reminderRepository.rows,
  ]) {
    for (const row of rows.values()) row.orgId = t.orgId
  }
}

/**
 * Switch the fake permission checker from allow-all to an allow-list
 * of exactly `keys` (the checker has no reset for its allowAll flag,
 * so the harness clears the private field directly).
 */
function allowOnly(t: Harness, ...keys: string[]): void {
  const checker = t.fake.permissions as unknown as {
    allowAll: boolean | null
  }
  checker.allowAll = null
  t.fake.permissions.allowed.clear()
  for (const key of keys) t.fake.permissions.allow(key as never)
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
    managerId?: string | null
    firstNameEn?: string
    lastNameEn?: string
  } = {}
): void {
  t.fake.employee.addEmployee({
    id,
    orgId: t.orgId,
    status: options.status ?? "ACTIVE",
    userId: options.userId ?? null,
    managerId: options.managerId ?? null,
    firstNameEn: options.firstNameEn ?? "Ada",
    lastNameEn: options.lastNameEn ?? "Lovelace",
  })
}

function coursesBase(orgId: string): string {
  return `/training/organizations/${orgId}/hr/training/courses`
}
function courseBase(orgId: string, courseId: string): string {
  return `${coursesBase(orgId)}/${courseId}`
}
function gapsBase(orgId: string): string {
  return `/training/organizations/${orgId}/hr/training/mandatory-gaps`
}
function sessionsBase(orgId: string): string {
  return `/training/organizations/${orgId}/hr/training/sessions`
}
function sessionBase(orgId: string, sessionId: string): string {
  return `${sessionsBase(orgId)}/${sessionId}`
}
function enrollmentsBase(orgId: string): string {
  return `/training/organizations/${orgId}/hr/training/enrollments`
}
function enrollmentBase(orgId: string, enrollmentId: string): string {
  return `${enrollmentsBase(orgId)}/${enrollmentId}`
}
function certificationsBase(orgId: string): string {
  return `/training/organizations/${orgId}/hr/certifications`
}
function certificationBase(orgId: string, certificationId: string): string {
  return `${certificationsBase(orgId)}/${certificationId}`
}

const COURSE_BODY = {
  code: "SAFETY-101",
  nameEn: "Workplace safety",
  nameAr: "سلامة مكان العمل",
  durationMinutes: 120,
}
const SESSION_BODY = {
  startsAt: "2026-02-01T09:00:00Z",
  endsAt: "2026-02-01T11:00:00Z",
  capacity: 10,
}

describe("training routes (integration)", { timeout: 120_000 }, () => {
  /* ------------------------------------------------------------- Authentication */
  describe("authentication", () => {
    it("rejects every training route without a token", async () => {
      const t = buildHarness()
      const courses = coursesBase(ZERO_ORG)
      const sessions = sessionsBase(ZERO_ORG)
      const enrollments = enrollmentsBase(ZERO_ORG)
      const certifications = certificationsBase(ZERO_ORG)
      const id = randomUUID()

      expectFailure(await t.anonymous.get(courses), 401)
      expectFailure(await t.anonymous.post(courses, { json: {} }), 401)
      expectFailure(await t.anonymous.get(gapsBase(ZERO_ORG)), 401)
      expectFailure(await t.anonymous.get(`${courses}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${courses}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${courses}/${id}`), 401)

      expectFailure(await t.anonymous.get(sessions), 401)
      expectFailure(await t.anonymous.post(sessions, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${sessions}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${sessions}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${sessions}/${id}`), 401)

      expectFailure(await t.anonymous.get(enrollments), 401)
      expectFailure(await t.anonymous.post(enrollments, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${enrollments}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${enrollments}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${enrollments}/${id}`), 401)

      expectFailure(await t.anonymous.get(certifications), 401)
      expectFailure(await t.anonymous.post(certifications, { json: {} }), 401)
      expectFailure(
        await t.anonymous.get(`${certifications}/my-certificates`),
        401
      )
      expectFailure(await t.anonymous.get(`${certifications}/expiring`), 401)
      expectFailure(await t.anonymous.get(`${certifications}/reminders`), 401)
      expectFailure(
        await t.anonymous.post(`${certifications}/reminders/run`, {
          json: {},
        }),
        401
      )
      expectFailure(await t.anonymous.get(`${certifications}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${certifications}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${certifications}/${id}`), 401)
    })
  })

  /* -------------------------------------------------------------- Authorization */
  describe("authorization", () => {
    it("rejects reads and writes without the grant, permission before the module gate", async () => {
      const t = buildHarness()
      t.fake.permissions.setAllow(false)
      t.fake.modules.setState("hr_training", "disabled")

      // Permission is checked before the module gate: the denial is
      // ROLE_PERMISSION_DENIED even while the module is disabled.
      expectFailure(
        await t.api.get(coursesBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.post(coursesBase(t.orgId), { json: COURSE_BODY }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(sessionsBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId: randomUUID(), employeeId: randomUUID() },
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(certificationsBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(`${certificationsBase(t.orgId)}/my-certificates`),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(`${certificationsBase(t.orgId)}/expiring`),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(`${certificationsBase(t.orgId)}/reminders`),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.post(`${certificationsBase(t.orgId)}/reminders/run`, {
          json: {},
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(gapsBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })

    it("gates mandatory gaps on both list keys and my-certificates on read", async () => {
      const t = buildHarness()
      // list:hr-course alone is not enough for the gap report
      // (D-TRN-9: list:hr-course + list:hr-certification).
      allowOnly(t, "list:hr-course")
      expectFailure(
        await t.api.get(gapsBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      // read:hr-certification alone reaches my-certificates
      // (server truth; the web tab is always visible, D-TRN-8).
      allowOnly(t, "read:hr-certification")
      const mine = await expectOk(
        await t.api.get<MyCertificationsResponse>(
          `${certificationsBase(t.orgId)}/my-certificates`
        ),
        200
      )
      expect(mine).toMatchObject({ total: 0, items: [] })
      // Reminders list needs list:, the run needs update: (D-TRN-11).
      expectFailure(
        await t.api.get(`${certificationsBase(t.orgId)}/reminders`),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      allowOnly(t, "list:hr-certification")
      expectFailure(
        await t.api.post(`${certificationsBase(t.orgId)}/reminders/run`, {
          json: {},
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })
  })

  /* ----------------------------------------------------------------- Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_training is disabled but leaves reads open", async () => {
      const courseId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
      })
      own(t)
      t.fake.modules.setState("hr_training", "disabled")
      const disabled = TrainingErrorCode.HR_TRAINING_MODULE_DISABLED

      expectFailure(
        await t.api.post(coursesBase(t.orgId), {
          json: { ...COURSE_BODY, code: "NEW-1" },
        }),
        403,
        disabled
      )
      expectFailure(
        await t.api.patch(courseBase(t.orgId, courseId), {
          json: { nameEn: "Renamed" },
        }),
        403,
        disabled
      )
      expectFailure(
        await t.api.delete(courseBase(t.orgId, courseId)),
        403,
        disabled
      )
      expectFailure(
        await t.api.post(sessionsBase(t.orgId), {
          json: { courseId, ...SESSION_BODY },
        }),
        403,
        disabled
      )
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId: randomUUID(), employeeId: randomUUID() },
        }),
        403,
        disabled
      )
      expectFailure(
        await t.api.post(certificationsBase(t.orgId), {
          json: {
            employeeId: randomUUID(),
            nameEn: "First aid",
            issuedOn: "2026-01-01",
          },
        }),
        403,
        disabled
      )
      // No reminder fires while the module is off (D-TRN-11).
      expectFailure(
        await t.api.post(`${certificationsBase(t.orgId)}/reminders/run`, {
          json: {},
        }),
        403,
        disabled
      )

      const courses = await expectOk(
        await t.api.get<CourseOffsetListResponse>(coursesBase(t.orgId)),
        200
      )
      expect(courses.total).toBe(1)
      const course = await expectOk(
        await t.api.get<CourseDto>(courseBase(t.orgId, courseId)),
        200
      )
      expect(course.id).toBe(courseId)
      for (const path of [
        sessionsBase(t.orgId),
        enrollmentsBase(t.orgId),
        certificationsBase(t.orgId),
        `${certificationsBase(t.orgId)}/my-certificates`,
        `${certificationsBase(t.orgId)}/expiring`,
        `${certificationsBase(t.orgId)}/reminders`,
        gapsBase(t.orgId),
      ]) {
        const list = await expectOk(
          await t.api.get<{ total: number }>(path),
          200
        )
        expect(list.total).toBe(0)
      }
    })
  })

  /* --------------------------------------------------------------------- Courses */
  describe("courses", () => {
    it("creates a course, refuses a duplicate code case-insensitively and an empty body with 422", async () => {
      const t = buildHarness()
      const created = await expectOk(
        await t.api.post<CourseDto>(coursesBase(t.orgId), {
          json: { ...COURSE_BODY, mandatory: true, validityMonths: 12 },
        }),
        201
      )
      expect(created).toMatchObject({
        code: "SAFETY-101",
        status: "ACTIVE",
        mandatory: true,
        validityMonths: 12,
        sessionCount: 0,
        certificationCount: 0,
      })

      expectFailure(
        await t.api.post(coursesBase(t.orgId), {
          json: { ...COURSE_BODY, code: "safety-101" },
        }),
        409,
        TrainingErrorCode.HR_COURSE_CODE_TAKEN
      )
      expectFailure(
        await t.api.post(coursesBase(t.orgId), { json: {} }),
        422
      )
    })

    it("lists with filters, gets, updates (archive) and 404s an unknown course", async () => {
      const activeId = randomUUID()
      const archivedId = randomUUID()
      const t = buildHarness({
        courses: [
          makeCourseRow({ id: activeId, code: "SAFE-1", mandatory: true }),
          makeCourseRow({
            id: archivedId,
            code: "OLD-1",
            status: "ARCHIVED",
          }),
        ],
      })
      own(t)

      const all = await expectOk(
        await t.api.get<CourseOffsetListResponse>(coursesBase(t.orgId)),
        200
      )
      expect(all.total).toBe(2)
      const mandatory = await expectOk(
        await t.api.get<CourseOffsetListResponse>(
          `${coursesBase(t.orgId)}?mandatory=true`
        ),
        200
      )
      expect(mandatory.items.map((c) => c.id)).toEqual([activeId])
      const archived = await expectOk(
        await t.api.get<CourseOffsetListResponse>(
          `${coursesBase(t.orgId)}?status=ARCHIVED`
        ),
        200
      )
      expect(archived.items.map((c) => c.id)).toEqual([archivedId])

      const got = await expectOk(
        await t.api.get<CourseDto>(courseBase(t.orgId, activeId)),
        200
      )
      expect(got.code).toBe("SAFE-1")
      expectFailure(
        await t.api.get(courseBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_COURSE_NOT_FOUND
      )

      const updated = await expectOk(
        await t.api.patch<CourseDto>(courseBase(t.orgId, activeId), {
          json: { status: "ARCHIVED" },
        }),
        200
      )
      expect(updated.status).toBe("ARCHIVED")
      // Archive is reversible (D-TRN-2); HR_COURSE_INVALID_STATE has
      // no reachable transition while the enum is ACTIVE/ARCHIVED.
      const restored = await expectOk(
        await t.api.patch<CourseDto>(courseBase(t.orgId, activeId), {
          json: { status: "ACTIVE" },
        }),
        200
      )
      expect(restored.status).toBe("ACTIVE")
      expectFailure(
        await t.api.patch(courseBase(t.orgId, activeId), {
          json: { code: "old-1" },
        }),
        409,
        TrainingErrorCode.HR_COURSE_CODE_TAKEN
      )
      expectFailure(
        await t.api.patch(courseBase(t.orgId, randomUUID()), {
          json: { nameEn: "Nope" },
        }),
        404,
        TrainingErrorCode.HR_COURSE_NOT_FOUND
      )
      expectFailure(
        await t.api.patch(courseBase(t.orgId, activeId), { json: {} }),
        422
      )
    })

    it("refuses to delete a referenced course and deletes an unreferenced one", async () => {
      const referencedId = randomUUID()
      const freeId = randomUUID()
      const t = buildHarness({
        courses: [
          makeCourseRow({ id: referencedId, code: "REF-1" }),
          makeCourseRow({ id: freeId, code: "FREE-1" }),
        ],
        sessions: [
          makeTrainingSessionRow({
            id: randomUUID(),
            courseId: referencedId,
          }),
        ],
      })
      own(t)

      expectFailure(
        await t.api.delete(courseBase(t.orgId, referencedId)),
        409,
        TrainingErrorCode.HR_COURSE_REFERENCED
      )
      expectFailure(
        await t.api.delete(courseBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_COURSE_NOT_FOUND
      )
      expectNoContent(await t.api.delete(courseBase(t.orgId, freeId)))
      expectFailure(
        await t.api.get(courseBase(t.orgId, freeId)),
        404,
        TrainingErrorCode.HR_COURSE_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------- Mandatory gaps */
  describe("mandatory gaps", () => {
    it("reports active employees without unexpired coverage for mandatory courses", async () => {
      const courseId = randomUUID()
      const archivedCourseId = randomUUID()
      const coveredId = randomUUID()
      const expiredId = randomUUID()
      const uncoveredId = randomUUID()
      const inactiveId = randomUUID()
      const t = buildHarness({
        courses: [
          makeCourseRow({ id: courseId, code: "MAND-1", mandatory: true }),
          makeCourseRow({
            id: archivedCourseId,
            code: "MAND-OLD",
            mandatory: true,
            status: "ARCHIVED",
          }),
          makeCourseRow({ id: randomUUID(), code: "OPT-1" }),
        ],
        certifications: [
          makeCertificationRow({
            id: randomUUID(),
            employeeId: coveredId,
            courseId,
            expiresOn: "2027-01-01",
          }),
          makeCertificationRow({
            id: randomUUID(),
            employeeId: expiredId,
            courseId,
            issuedOn: "2024-01-01",
            expiresOn: "2025-01-01",
          }),
          // Revoked coverage does not count.
          makeCertificationRow({
            id: randomUUID(),
            employeeId: uncoveredId,
            courseId,
            expiresOn: "2027-01-01",
            revokedAt: new Date("2025-12-01T00:00:00Z"),
          }),
        ],
      })
      own(t)
      addEmployee(t, coveredId)
      addEmployee(t, expiredId, { firstNameEn: "Grace", lastNameEn: "Hopper" })
      addEmployee(t, uncoveredId, {
        firstNameEn: "Alan",
        lastNameEn: "Turing",
      })
      // Mandatory means all ACTIVE employees in v1 (D-TRN-9).
      addEmployee(t, inactiveId, { status: "TERMINATED" })

      const gaps = await expectOk(
        await t.api.get<MandatoryTrainingGapsResponse>(gapsBase(t.orgId)),
        200
      )
      expect(gaps.total).toBe(2)
      expect(gaps.items.map((g) => g.employeeId).sort()).toEqual(
        [expiredId, uncoveredId].sort()
      )
      expect(gaps.items[0]).toMatchObject({
        courseId,
        courseCode: "MAND-1",
      })
      const filtered = await expectOk(
        await t.api.get<MandatoryTrainingGapsResponse>(
          `${gapsBase(t.orgId)}?courseId=${archivedCourseId}`
        ),
        200
      )
      expect(filtered.total).toBe(0)
    })
  })

  /* -------------------------------------------------------------------- Sessions */
  describe("sessions", () => {
    it("creates a DRAFT session with course-name title fallback and refuses bad references", async () => {
      const courseId = randomUUID()
      const archivedId = randomUUID()
      const trainerId = randomUUID()
      const t = buildHarness({
        courses: [
          makeCourseRow({ id: courseId }),
          makeCourseRow({ id: archivedId, code: "OLD-2", status: "ARCHIVED" }),
        ],
      })
      own(t)
      addEmployee(t, trainerId)

      const created = await expectOk(
        await t.api.post<TrainingSessionDto>(sessionsBase(t.orgId), {
          json: { courseId, ...SESSION_BODY, trainerEmployeeId: trainerId },
        }),
        201
      )
      expect(created).toMatchObject({
        status: "DRAFT",
        titleEn: "Workplace safety",
        courseCode: "SAFETY-101",
        enrolledCount: 0,
        capacity: 10,
      })

      expectFailure(
        await t.api.post(sessionsBase(t.orgId), {
          json: { courseId: randomUUID(), ...SESSION_BODY },
        }),
        404,
        TrainingErrorCode.HR_TRAINING_SESSION_COURSE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(sessionsBase(t.orgId), {
          json: { courseId: archivedId, ...SESSION_BODY },
        }),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_INVALID_STATE
      )
      expectFailure(
        await t.api.post(sessionsBase(t.orgId), {
          json: {
            courseId,
            ...SESSION_BODY,
            trainerEmployeeId: randomUUID(),
          },
        }),
        404,
        TrainingErrorCode.HR_TRAINING_SESSION_TRAINER_NOT_FOUND
      )
      expectFailure(
        await t.api.post(sessionsBase(t.orgId), {
          json: {
            courseId,
            startsAt: SESSION_BODY.endsAt,
            endsAt: SESSION_BODY.startsAt,
            capacity: 1,
          },
        }),
        422
      )
      expectFailure(
        await t.api.post(sessionsBase(t.orgId), { json: {} }),
        422
      )
    })

    it("lists, gets, moves status, guards capacity shrink and terminal sessions", async () => {
      const courseId = randomUUID()
      const sessionId = randomUUID()
      const completedId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({
            id: sessionId,
            courseId,
            status: "SCHEDULED",
            capacity: 2,
          }),
          makeTrainingSessionRow({
            id: completedId,
            courseId,
            status: "COMPLETED",
          }),
        ],
        enrollments: [
          makeEnrollmentRow({
            id: randomUUID(),
            sessionId,
            employeeId: randomUUID(),
          }),
          makeEnrollmentRow({
            id: randomUUID(),
            sessionId,
            employeeId: randomUUID(),
            status: "ATTENDED",
          }),
          makeEnrollmentRow({
            id: randomUUID(),
            sessionId,
            employeeId: randomUUID(),
            status: "CANCELLED",
          }),
        ],
      })
      own(t)

      const list = await expectOk(
        await t.api.get<TrainingSessionOffsetListResponse>(
          `${sessionsBase(t.orgId)}?status=SCHEDULED`
        ),
        200
      )
      expect(list.items.map((s) => s.id)).toEqual([sessionId])
      expect(list.items[0]?.enrolledCount).toBe(2)

      const got = await expectOk(
        await t.api.get<TrainingSessionDto>(sessionBase(t.orgId, sessionId)),
        200
      )
      expect(got.enrolledCount).toBe(2)
      expectFailure(
        await t.api.get(sessionBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_TRAINING_SESSION_NOT_FOUND
      )

      // Capacity cannot shrink below seat-consuming enrollments.
      expectFailure(
        await t.api.patch(sessionBase(t.orgId, sessionId), {
          json: { capacity: 1 },
        }),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(sessionBase(t.orgId, sessionId), {
          json: { status: "DRAFT" },
        }),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(sessionBase(t.orgId, sessionId), {
          json: { trainerEmployeeId: randomUUID() },
        }),
        404,
        TrainingErrorCode.HR_TRAINING_SESSION_TRAINER_NOT_FOUND
      )
      const cancelled = await expectOk(
        await t.api.patch<TrainingSessionDto>(
          sessionBase(t.orgId, sessionId),
          { json: { status: "CANCELLED" } }
        ),
        200
      )
      expect(cancelled.status).toBe("CANCELLED")
      // Terminal sessions are read-only history.
      expectFailure(
        await t.api.patch(sessionBase(t.orgId, completedId), {
          json: { location: "Room 2" },
        }),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(sessionBase(t.orgId, randomUUID()), {
          json: { location: "Room 2" },
        }),
        404,
        TrainingErrorCode.HR_TRAINING_SESSION_NOT_FOUND
      )
      expectFailure(
        await t.api.patch(sessionBase(t.orgId, sessionId), { json: {} }),
        422
      )
    })

    it("deletes only an empty DRAFT session", async () => {
      const courseId = randomUUID()
      const draftId = randomUUID()
      const scheduledId = randomUUID()
      const referencedId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({ id: draftId, courseId, status: "DRAFT" }),
          makeTrainingSessionRow({
            id: scheduledId,
            courseId,
            status: "SCHEDULED",
          }),
          makeTrainingSessionRow({
            id: referencedId,
            courseId,
            status: "DRAFT",
          }),
        ],
        enrollments: [
          makeEnrollmentRow({
            id: randomUUID(),
            sessionId: referencedId,
            employeeId: randomUUID(),
          }),
        ],
      })
      own(t)

      expectFailure(
        await t.api.delete(sessionBase(t.orgId, referencedId)),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_REFERENCED
      )
      expectFailure(
        await t.api.delete(sessionBase(t.orgId, scheduledId)),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_INVALID_STATE
      )
      expectFailure(
        await t.api.delete(sessionBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_TRAINING_SESSION_NOT_FOUND
      )
      expectNoContent(await t.api.delete(sessionBase(t.orgId, draftId)))
    })
  })

  /* ----------------------------------------------------------------- Enrollments */
  describe("enrollments", () => {
    it("enrols on DRAFT and SCHEDULED sessions and refuses bad references and states", async () => {
      const courseId = randomUUID()
      const draftId = randomUUID()
      const scheduledId = randomUUID()
      const completedId = randomUUID()
      const employeeId = randomUUID()
      const secondId = randomUUID()
      const inactiveId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({ id: draftId, courseId, status: "DRAFT" }),
          makeTrainingSessionRow({
            id: scheduledId,
            courseId,
            status: "SCHEDULED",
          }),
          makeTrainingSessionRow({
            id: completedId,
            courseId,
            status: "COMPLETED",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)
      addEmployee(t, secondId)
      addEmployee(t, inactiveId, { status: "SUSPENDED" })

      // Server truth (web offers SCHEDULED only): DRAFT accepts too.
      const onDraft = await expectOk(
        await t.api.post<EnrollmentDto>(enrollmentsBase(t.orgId), {
          json: { sessionId: draftId, employeeId },
        }),
        201
      )
      expect(onDraft).toMatchObject({
        status: "ENROLLED",
        employeeName: "Ada Lovelace",
        courseId,
      })
      await expectOk(
        await t.api.post<EnrollmentDto>(enrollmentsBase(t.orgId), {
          json: { sessionId: scheduledId, employeeId: secondId },
        }),
        201
      )

      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId: draftId, employeeId },
        }),
        409,
        TrainingErrorCode.HR_ENROLLMENT_DUPLICATE
      )
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId: completedId, employeeId: secondId },
        }),
        409,
        TrainingErrorCode.HR_ENROLLMENT_INVALID_STATE
      )
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId: randomUUID(), employeeId: secondId },
        }),
        404,
        TrainingErrorCode.HR_ENROLLMENT_SESSION_NOT_FOUND
      )
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId: draftId, employeeId: randomUUID() },
        }),
        404,
        TrainingErrorCode.HR_ENROLLMENT_EMPLOYEE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId: draftId, employeeId: inactiveId },
        }),
        409,
        TrainingErrorCode.HR_ENROLLMENT_EMPLOYEE_INACTIVE
      )
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), { json: {} }),
        422
      )
    })

    it("AC1: concurrent enrollments at capacity 1 — exactly one succeeds", async () => {
      const courseId = randomUUID()
      const sessionId = randomUUID()
      const firstId = randomUUID()
      const secondId = randomUUID()
      const thirdId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({
            id: sessionId,
            courseId,
            status: "SCHEDULED",
            capacity: 1,
          }),
        ],
      })
      own(t)
      addEmployee(t, firstId)
      addEmployee(t, secondId)
      addEmployee(t, thirdId)

      const results = await Promise.all([
        t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId, employeeId: firstId },
        }),
        t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId, employeeId: secondId },
        }),
      ])
      const statuses = results.map((r) => r.status).sort()
      expect(statuses).toEqual([201, 409])
      const refused = results.find((r) => r.status === 409)
      expect(refused && expectFailure(refused, 409)).toMatchObject({
        code: TrainingErrorCode.HR_TRAINING_SESSION_FULL,
      })
      // A later sequential attempt is refused the same way.
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId, employeeId: thirdId },
        }),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_FULL
      )
      const list = await expectOk(
        await t.api.get<EnrollmentOffsetListResponse>(
          `${enrollmentsBase(t.orgId)}?sessionId=${sessionId}`
        ),
        200
      )
      expect(list.total).toBe(1)
    })

    it("lists, gets, records attendance/result, guards transitions and deletes", async () => {
      const courseId = randomUUID()
      const sessionId = randomUUID()
      const enrollmentId = randomUUID()
      const absentId = randomUUID()
      const cancelledId = randomUUID()
      const employeeId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({
            id: sessionId,
            courseId,
            status: "SCHEDULED",
            capacity: 1,
          }),
        ],
        enrollments: [
          makeEnrollmentRow({ id: enrollmentId, sessionId, employeeId }),
          makeEnrollmentRow({
            id: absentId,
            sessionId,
            employeeId: randomUUID(),
            status: "ABSENT",
          }),
          makeEnrollmentRow({
            id: cancelledId,
            sessionId,
            employeeId: randomUUID(),
            status: "CANCELLED",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      const list = await expectOk(
        await t.api.get<EnrollmentOffsetListResponse>(
          `${enrollmentsBase(t.orgId)}?employeeId=${employeeId}`
        ),
        200
      )
      expect(list.items.map((e) => e.id)).toEqual([enrollmentId])
      const got = await expectOk(
        await t.api.get<EnrollmentDto>(
          enrollmentBase(t.orgId, enrollmentId)
        ),
        200
      )
      expect(got.employeeName).toBe("Ada Lovelace")
      expectFailure(
        await t.api.get(enrollmentBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_ENROLLMENT_NOT_FOUND
      )

      // A result without ATTENDED is refused by the service.
      expectFailure(
        await t.api.patch(enrollmentBase(t.orgId, enrollmentId), {
          json: { result: "PASSED" },
        }),
        409,
        TrainingErrorCode.HR_ENROLLMENT_INVALID_STATE
      )
      const attended = await expectOk(
        await t.api.patch<EnrollmentDto>(
          enrollmentBase(t.orgId, enrollmentId),
          { json: { status: "ATTENDED", result: "PASSED" } }
        ),
        200
      )
      expect(attended).toMatchObject({ status: "ATTENDED", result: "PASSED" })
      // Attendance history is kept: ATTENDED cannot be deleted.
      expectFailure(
        await t.api.delete(enrollmentBase(t.orgId, enrollmentId)),
        409,
        TrainingErrorCode.HR_ENROLLMENT_INVALID_STATE
      )
      // ABSENT -> ATTENDED takes a seat; the session is full.
      expectFailure(
        await t.api.patch(enrollmentBase(t.orgId, absentId), {
          json: { status: "ATTENDED" },
        }),
        409,
        TrainingErrorCode.HR_TRAINING_SESSION_FULL
      )
      // CANCELLED is terminal.
      expectFailure(
        await t.api.patch(enrollmentBase(t.orgId, cancelledId), {
          json: { status: "ENROLLED" },
        }),
        409,
        TrainingErrorCode.HR_ENROLLMENT_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(enrollmentBase(t.orgId, randomUUID()), {
          json: { notes: "x" },
        }),
        404,
        TrainingErrorCode.HR_ENROLLMENT_NOT_FOUND
      )
      expectFailure(
        await t.api.patch(enrollmentBase(t.orgId, enrollmentId), {
          json: {},
        }),
        422
      )
      expectFailure(
        await t.api.delete(enrollmentBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_ENROLLMENT_NOT_FOUND
      )
      expectNoContent(await t.api.delete(enrollmentBase(t.orgId, cancelledId)))
    })
  })

  /* -------------------------------------------------------------- Certifications */
  describe("certifications", () => {
    it("creates course-linked with name/expiry defaults and name-only with no expiry", async () => {
      const courseId = randomUUID()
      const employeeId = randomUUID()
      const t = buildHarness({
        courses: [
          makeCourseRow({ id: courseId, validityMonths: 1 }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      const linked = await expectOk(
        await t.api.post<CertificationDto>(certificationsBase(t.orgId), {
          json: {
            employeeId,
            courseId,
            certificateNumber: "CERT-9",
            issuedOn: "2026-01-31",
          },
        }),
        201
      )
      // Name snapshot from the course; expires_on = issued + 1 month,
      // clamped to the month end and then stored (D-TRN-6).
      expect(linked).toMatchObject({
        nameEn: "Workplace safety",
        certificateNumber: "CERT-9",
        expiresOn: "2026-02-28",
        validity: "VALID",
      })

      const nameOnly = await expectOk(
        await t.api.post<CertificationDto>(certificationsBase(t.orgId), {
          json: {
            employeeId,
            nameEn: "First aid",
            issuedOn: "2025-06-01",
          },
        }),
        201
      )
      expect(nameOnly).toMatchObject({
        courseId: null,
        expiresOn: null,
        validity: "NO_EXPIRY",
      })

      expectFailure(
        await t.api.post(certificationsBase(t.orgId), {
          json: { employeeId: randomUUID(), nameEn: "X", issuedOn: "2026-01-01" },
        }),
        404,
        TrainingErrorCode.HR_CERTIFICATION_EMPLOYEE_NOT_FOUND
      )
      expectFailure(
        await t.api.post(certificationsBase(t.orgId), {
          json: {
            employeeId,
            courseId: randomUUID(),
            issuedOn: "2026-01-01",
          },
        }),
        404,
        TrainingErrorCode.HR_CERTIFICATION_COURSE_NOT_FOUND
      )
      // At least one of course / name is required.
      expectFailure(
        await t.api.post(certificationsBase(t.orgId), {
          json: { employeeId, issuedOn: "2026-01-01" },
        }),
        422
      )
      expectFailure(
        await t.api.post(certificationsBase(t.orgId), { json: {} }),
        422
      )
    })

    it("lists without the certificate number, gets with it, filters by validity", async () => {
      const employeeId = randomUUID()
      const validId = randomUUID()
      const expiredId = randomUUID()
      const t = buildHarness({
        certifications: [
          makeCertificationRow({
            id: validId,
            employeeId,
            courseId: null,
            certificateNumber: "SECRET-1",
            issuedOn: "2025-01-01",
            expiresOn: "2027-01-01",
          }),
          makeCertificationRow({
            id: expiredId,
            employeeId,
            courseId: null,
            issuedOn: "2024-01-01",
            expiresOn: "2025-01-01",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      const list = await expectOk(
        await t.api.get<CertificationOffsetListResponse>(
          certificationsBase(t.orgId)
        ),
        200
      )
      expect(list.total).toBe(2)
      // Certificate number is detail-only (D-TRN-14).
      for (const item of list.items) {
        expect(item).not.toHaveProperty("certificateNumber")
      }
      const expired = await expectOk(
        await t.api.get<CertificationOffsetListResponse>(
          `${certificationsBase(t.orgId)}?validity=EXPIRED`
        ),
        200
      )
      expect(expired.items.map((c) => c.id)).toEqual([expiredId])
      expect(expired.items[0]?.validity).toBe("EXPIRED")

      const got = await expectOk(
        await t.api.get<CertificationDto>(
          certificationBase(t.orgId, validId)
        ),
        200
      )
      expect(got.certificateNumber).toBe("SECRET-1")
      expectFailure(
        await t.api.get(certificationBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_CERTIFICATION_NOT_FOUND
      )
    })

    it("revokes one-way via PATCH, cancelling pending reminders, and guards bad patches", async () => {
      const employeeId = randomUUID()
      const certificationId = randomUUID()
      const reminderId = randomUUID()
      const t = buildHarness({
        certifications: [
          makeCertificationRow({
            id: certificationId,
            employeeId,
            courseId: null,
            nameEn: "First aid",
            nameAr: null,
            issuedOn: "2025-01-01",
            expiresOn: "2026-01-20",
          }),
        ],
        reminders: [
          makeCertificationReminderRow({
            id: reminderId,
            certificationId,
            employeeId,
            expiresOn: "2026-01-20",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      expectFailure(
        await t.api.patch(certificationBase(t.orgId, certificationId), {
          json: { expiresOn: "2024-12-31" },
        }),
        409,
        TrainingErrorCode.HR_CERTIFICATION_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(certificationBase(t.orgId, certificationId), {
          json: { nameEn: null, nameAr: null },
        }),
        409,
        TrainingErrorCode.HR_CERTIFICATION_INVALID_STATE
      )
      expectFailure(
        await t.api.patch(certificationBase(t.orgId, randomUUID()), {
          json: { nameEn: "Nope" },
        }),
        404,
        TrainingErrorCode.HR_CERTIFICATION_NOT_FOUND
      )
      expectFailure(
        await t.api.patch(certificationBase(t.orgId, certificationId), {
          json: {},
        }),
        422
      )

      const revoked = await expectOk(
        await t.api.patch<CertificationDto>(
          certificationBase(t.orgId, certificationId),
          {
            json: {
              revokedAt: "2026-01-01T00:00:00Z",
              revokedReason: "Issued in error",
            },
          }
        ),
        200
      )
      expect(revoked.validity).toBe("REVOKED")
      expect(
        t.fake.reminderRepository.rows.get(reminderId)?.status
      ).toBe("CANCELLED")
      // Revoke is the soft void and is one-way (D-TRN-6).
      expectFailure(
        await t.api.patch(certificationBase(t.orgId, certificationId), {
          json: { revokedAt: null, revokedReason: null },
        }),
        409,
        TrainingErrorCode.HR_CERTIFICATION_INVALID_STATE
      )
    })

    it("refuses delete while reminders or attachments exist, deletes when free", async () => {
      const employeeId = randomUUID()
      const withReminderId = randomUUID()
      const withAttachmentId = randomUUID()
      const freeId = randomUUID()
      const t = buildHarness({
        certifications: [
          makeCertificationRow({
            id: withReminderId,
            employeeId,
            courseId: null,
          }),
          makeCertificationRow({
            id: withAttachmentId,
            employeeId,
            courseId: null,
          }),
          makeCertificationRow({ id: freeId, employeeId, courseId: null }),
        ],
        reminders: [
          makeCertificationReminderRow({
            id: randomUUID(),
            certificationId: withReminderId,
            employeeId,
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)
      t.fake.certificationRepository.attachmentCounts.set(withAttachmentId, 1)

      expectFailure(
        await t.api.delete(certificationBase(t.orgId, withReminderId)),
        409,
        TrainingErrorCode.HR_CERTIFICATION_REFERENCED
      )
      expectFailure(
        await t.api.delete(certificationBase(t.orgId, withAttachmentId)),
        409,
        TrainingErrorCode.HR_CERTIFICATION_REFERENCED
      )
      expectFailure(
        await t.api.delete(certificationBase(t.orgId, randomUUID())),
        404,
        TrainingErrorCode.HR_CERTIFICATION_NOT_FOUND
      )
      expectNoContent(await t.api.delete(certificationBase(t.orgId, freeId)))
    })
  })

  /* ------------------------------------------------------------ My certificates */
  describe("my certificates", () => {
    it("derives the employee from the linked member and returns only their certificates", async () => {
      const actorId = randomUUID()
      const mineId = randomUUID()
      const otherId = randomUUID()
      const myCertId = randomUUID()
      const t = buildHarness(
        {
          certifications: [
            makeCertificationRow({
              id: myCertId,
              employeeId: mineId,
              courseId: null,
            }),
            makeCertificationRow({
              id: randomUUID(),
              employeeId: otherId,
              courseId: null,
            }),
          ],
        },
        actorId
      )
      own(t)
      addEmployee(t, mineId, { userId: actorId })
      addEmployee(t, otherId)
      // The live resolver (#464) supplies the linked employee id; a
      // present resolver is authoritative, with no user-id fallback.
      t.fake.scope.employeeId = mineId

      // The literal my-certificates segment is not swallowed by
      // {certificationId} (registration order in hono-routes/index).
      const mine = await expectOk(
        await t.api.get<MyCertificationsResponse>(
          `${certificationsBase(t.orgId)}/my-certificates`
        ),
        200
      )
      expect(mine.items.map((c) => c.id)).toEqual([myCertId])

      // An actor with no linked employee gets an empty page. The fake
      // resolver ignores the actor (#464), so arrange the stranger's
      // own-unlinked resolution explicitly: own scope with no linked
      // employee row.
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = null
      const unlinked = await expectOk(
        await t.anonymous
          .withToken(randomUUID())
          .get<MyCertificationsResponse>(
            `${certificationsBase(t.orgId)}/my-certificates`
          ),
        200
      )
      expect(unlinked).toMatchObject({ total: 0, items: [] })

      // A denied own scope (#464) suppresses the linked row in the
      // resolver; employeeId null must not fall back to the user link.
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = null
      const denied = await expectOk(
        await t.api.get<MyCertificationsResponse>(
          `${certificationsBase(t.orgId)}/my-certificates`
        ),
        200
      )
      expect(denied).toMatchObject({ total: 0, items: [] })
    })
  })

  /* ------------------------------------------------------------------- Expiring */
  describe("expiring certifications (AC2)", () => {
    it("uses the organization time zone for today, boundary inclusive", async () => {
      const employeeId = randomUUID()
      const expiredInOrgId = randomUUID()
      const boundaryId = randomUUID()
      const outsideId = randomUUID()
      const revokedId = randomUUID()
      const t = buildHarness({
        certifications: [
          // Expires 2026-01-01: still EXPIRING in UTC on
          // 2026-01-01T11:30Z, already EXPIRED in Auckland
          // (2026-01-02 local). The org zone decides (D-TRN-10).
          makeCertificationRow({
            id: expiredInOrgId,
            employeeId,
            courseId: null,
            issuedOn: "2025-01-01",
            expiresOn: "2026-01-01",
          }),
          // Org today (2026-01-02) + largest lead (30) = 2026-02-01.
          makeCertificationRow({
            id: boundaryId,
            employeeId,
            courseId: null,
            issuedOn: "2025-02-01",
            expiresOn: "2026-02-01",
          }),
          makeCertificationRow({
            id: outsideId,
            employeeId,
            courseId: null,
            issuedOn: "2025-02-02",
            expiresOn: "2026-02-02",
          }),
          makeCertificationRow({
            id: revokedId,
            employeeId,
            courseId: null,
            issuedOn: "2025-01-15",
            expiresOn: "2026-01-15",
            revokedAt: new Date("2025-12-01T00:00:00Z"),
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)
      t.fake.clock.setNow(new Date("2026-01-01T11:30:00Z"))
      t.fake.organization.setTimezone("Pacific/Auckland")

      const expiring = await expectOk(
        await t.api.get<ExpiringCertificationsResponse>(
          `${certificationsBase(t.orgId)}/expiring`
        ),
        200
      )
      expect(expiring.items.map((c) => c.id)).toEqual([boundaryId])
      expect(expiring.items[0]?.validity).toBe("EXPIRING")

      const withExpired = await expectOk(
        await t.api.get<ExpiringCertificationsResponse>(
          `${certificationsBase(t.orgId)}/expiring?includeExpired=true`
        ),
        200
      )
      expect(withExpired.items.map((c) => c.id)).toEqual([
        expiredInOrgId,
        boundaryId,
      ])
      expect(withExpired.items[0]?.validity).toBe("EXPIRED")

      // withinDays narrows the default window; it cannot widen it.
      const narrowed = await expectOk(
        await t.api.get<ExpiringCertificationsResponse>(
          `${certificationsBase(t.orgId)}/expiring?withinDays=7`
        ),
        200
      )
      expect(narrowed.total).toBe(0)
      const widened = await expectOk(
        await t.api.get<ExpiringCertificationsResponse>(
          `${certificationsBase(t.orgId)}/expiring?withinDays=90`
        ),
        200
      )
      expect(widened.items.map((c) => c.id)).toEqual([boundaryId])
    })
  })

  /* ------------------------------------------------------------------ Reminders */
  describe("certification reminders (AC3)", () => {
    it("creates one reminder per certification + lead time and is idempotent on re-run", async () => {
      const employeeId = randomUUID()
      const dueBothId = randomUUID()
      const dueThirtyId = randomUUID()
      const expiredId = randomUUID()
      const revokedId = randomUUID()
      const t = buildHarness({
        certifications: [
          // Clock is 2026-01-01 (UTC): expires in 7 days, so both
          // the 30-day and 7-day leads are due.
          makeCertificationRow({
            id: dueBothId,
            employeeId,
            courseId: null,
            issuedOn: "2025-01-08",
            expiresOn: "2026-01-08",
          }),
          // Expires in 20 days: only the 30-day lead is due.
          makeCertificationRow({
            id: dueThirtyId,
            employeeId,
            courseId: null,
            issuedOn: "2025-01-21",
            expiresOn: "2026-01-21",
          }),
          // Already expired: no late reminder (expiring list flags it).
          makeCertificationRow({
            id: expiredId,
            employeeId,
            courseId: null,
            issuedOn: "2024-12-01",
            expiresOn: "2025-12-01",
          }),
          makeCertificationRow({
            id: revokedId,
            employeeId,
            courseId: null,
            issuedOn: "2025-01-08",
            expiresOn: "2026-01-08",
            revokedAt: new Date("2025-12-01T00:00:00Z"),
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      const first = await expectOk(
        await t.api.post<RunCertificationRemindersResponse>(
          `${certificationsBase(t.orgId)}/reminders/run`,
          { json: {} }
        ),
        200
      )
      expect(first).toMatchObject({ createdCount: 3, leadDays: [30, 7] })

      const second = await expectOk(
        await t.api.post<RunCertificationRemindersResponse>(
          `${certificationsBase(t.orgId)}/reminders/run`,
          { json: {} }
        ),
        200
      )
      expect(second.createdCount).toBe(0)
      expect(second.skippedCount).toBe(3)

      const reminders = await expectOk(
        await t.api.get<CertificationRemindersResponse>(
          `${certificationsBase(t.orgId)}/reminders?status=PENDING`
        ),
        200
      )
      expect(reminders.total).toBe(3)
      const keys = reminders.items
        .map((r) => `${r.certificationId}:${r.leadDays}`)
        .sort()
      expect(keys).toEqual(
        [
          `${dueBothId}:30`,
          `${dueBothId}:7`,
          `${dueThirtyId}:30`,
        ].sort()
      )
      expect(reminders.items[0]).toMatchObject({
        employeeName: "Ada Lovelace",
        status: "PENDING",
      })
    })

    it("stops pending reminders when the expiry date moves, then re-creates on the new key", async () => {
      const employeeId = randomUUID()
      const certificationId = randomUUID()
      const t = buildHarness({
        certifications: [
          makeCertificationRow({
            id: certificationId,
            employeeId,
            courseId: null,
            issuedOn: "2025-01-08",
            expiresOn: "2026-01-08",
          }),
        ],
      })
      own(t)
      addEmployee(t, employeeId)

      await expectOk(
        await t.api.post<RunCertificationRemindersResponse>(
          `${certificationsBase(t.orgId)}/reminders/run`,
          { json: {} }
        ),
        200
      )
      await expectOk(
        await t.api.patch<CertificationDto>(
          certificationBase(t.orgId, certificationId),
          { json: { expiresOn: "2026-01-25" } }
        ),
        200
      )
      const cancelled = await expectOk(
        await t.api.get<CertificationRemindersResponse>(
          `${certificationsBase(t.orgId)}/reminders?status=CANCELLED`
        ),
        200
      )
      expect(cancelled.total).toBe(2)

      const rerun = await expectOk(
        await t.api.post<RunCertificationRemindersResponse>(
          `${certificationsBase(t.orgId)}/reminders/run`,
          { json: {} }
        ),
        200
      )
      // New expiry is 24 days out: only the 30-day lead is due.
      expect(rerun.createdCount).toBe(1)
      const pending = await expectOk(
        await t.api.get<CertificationRemindersResponse>(
          `${certificationsBase(t.orgId)}/reminders?status=PENDING`
        ),
        200
      )
      expect(pending.items).toHaveLength(1)
      expect(pending.items[0]).toMatchObject({
        leadDays: 30,
        expiresOn: "2026-01-25",
      })
    })
  })

  /* ------------------------------------------------------- Scope and isolation */
  describe("scope and tenant isolation", () => {
    it("hides another organization's rows on every resource", async () => {
      const otherOrg = randomUUID()
      const courseId = randomUUID()
      const sessionId = randomUUID()
      const enrollmentId = randomUUID()
      const certificationId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId, orgId: otherOrg })],
        sessions: [
          makeTrainingSessionRow({
            id: sessionId,
            orgId: otherOrg,
            courseId,
          }),
        ],
        enrollments: [
          makeEnrollmentRow({
            id: enrollmentId,
            orgId: otherOrg,
            sessionId,
            employeeId: randomUUID(),
          }),
        ],
        certifications: [
          makeCertificationRow({
            id: certificationId,
            orgId: otherOrg,
            employeeId: randomUUID(),
            courseId: null,
          }),
        ],
      })
      // No own(): rows stay in the other organization.

      expectFailure(
        await t.api.get(courseBase(t.orgId, courseId)),
        404,
        TrainingErrorCode.HR_COURSE_NOT_FOUND
      )
      expectFailure(
        await t.api.get(sessionBase(t.orgId, sessionId)),
        404,
        TrainingErrorCode.HR_TRAINING_SESSION_NOT_FOUND
      )
      expectFailure(
        await t.api.get(enrollmentBase(t.orgId, enrollmentId)),
        404,
        TrainingErrorCode.HR_ENROLLMENT_NOT_FOUND
      )
      expectFailure(
        await t.api.get(certificationBase(t.orgId, certificationId)),
        404,
        TrainingErrorCode.HR_CERTIFICATION_NOT_FOUND
      )
      for (const path of [
        coursesBase(t.orgId),
        sessionsBase(t.orgId),
        enrollmentsBase(t.orgId),
        certificationsBase(t.orgId),
      ]) {
        const list = await expectOk(
          await t.api.get<{ total: number }>(path),
          200
        )
        expect(list.total).toBe(0)
      }
    })

    it("narrows enrollments/certifications to own scope; catalog stays org-wide", async () => {
      const courseId = randomUUID()
      const sessionId = randomUUID()
      const mineId = randomUUID()
      const otherId = randomUUID()
      const myEnrollmentId = randomUUID()
      const otherEnrollmentId = randomUUID()
      const otherCertId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({ id: sessionId, courseId }),
        ],
        enrollments: [
          makeEnrollmentRow({
            id: myEnrollmentId,
            sessionId,
            employeeId: mineId,
          }),
          makeEnrollmentRow({
            id: otherEnrollmentId,
            sessionId,
            employeeId: otherId,
          }),
        ],
        certifications: [
          makeCertificationRow({
            id: randomUUID(),
            employeeId: mineId,
            courseId: null,
          }),
          makeCertificationRow({
            id: otherCertId,
            employeeId: otherId,
            courseId: null,
          }),
        ],
      })
      own(t)
      addEmployee(t, mineId)
      addEmployee(t, otherId)
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = mineId

      const enrollments = await expectOk(
        await t.api.get<EnrollmentOffsetListResponse>(
          enrollmentsBase(t.orgId)
        ),
        200
      )
      expect(enrollments.items.map((e) => e.id)).toEqual([myEnrollmentId])
      expectFailure(
        await t.api.get(enrollmentBase(t.orgId, otherEnrollmentId)),
        404,
        TrainingErrorCode.HR_ENROLLMENT_NOT_FOUND
      )
      const certifications = await expectOk(
        await t.api.get<CertificationOffsetListResponse>(
          certificationsBase(t.orgId)
        ),
        200
      )
      expect(certifications.total).toBe(1)
      expectFailure(
        await t.api.get(certificationBase(t.orgId, otherCertId)),
        404,
        TrainingErrorCode.HR_CERTIFICATION_NOT_FOUND
      )
      // Creating outside scope is a scope denial, not a 404.
      expectFailure(
        await t.api.post(enrollmentsBase(t.orgId), {
          json: { sessionId, employeeId: otherId },
        }),
        403,
        TrainingErrorCode.HR_ENROLLMENT_FORBIDDEN
      )
      expectFailure(
        await t.api.post(certificationsBase(t.orgId), {
          json: {
            employeeId: otherId,
            nameEn: "First aid",
            issuedOn: "2026-01-01",
          },
        }),
        403,
        TrainingErrorCode.HR_CERTIFICATION_FORBIDDEN
      )
      // Courses/sessions are the org catalog: scope does not narrow.
      const courses = await expectOk(
        await t.api.get<CourseOffsetListResponse>(coursesBase(t.orgId)),
        200
      )
      expect(courses.total).toBe(1)
    })

    it("direct-reports scope includes reports; unlinked own scope is an empty page", async () => {
      const courseId = randomUUID()
      const sessionId = randomUUID()
      const managerId = randomUUID()
      const reportId = randomUUID()
      const outsiderId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [makeTrainingSessionRow({ id: sessionId, courseId })],
        enrollments: [
          makeEnrollmentRow({
            id: randomUUID(),
            sessionId,
            employeeId: reportId,
          }),
          makeEnrollmentRow({
            id: randomUUID(),
            sessionId,
            employeeId: outsiderId,
          }),
        ],
      })
      own(t)
      addEmployee(t, managerId)
      addEmployee(t, reportId, { managerId })
      addEmployee(t, outsiderId)
      t.fake.scope.scope = "direct-reports"
      t.fake.scope.employeeId = managerId

      const enrollments = await expectOk(
        await t.api.get<EnrollmentOffsetListResponse>(
          enrollmentsBase(t.orgId)
        ),
        200
      )
      expect(enrollments.items.map((e) => e.employeeId)).toEqual([reportId])

      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = null
      const empty = await expectOk(
        await t.api.get<EnrollmentOffsetListResponse>(
          enrollmentsBase(t.orgId)
        ),
        200
      )
      expect(empty).toMatchObject({ total: 0, items: [] })
    })
  })

  /* ---------------------------------------------------------------- Attachments */
  describe("certification attachments (D-TRN-7)", () => {
    it("registers hr_certification with read/update permissions and an org-scoped existence check", async () => {
      const target = ATTACHMENT_TARGETS.hr_certification
      expect(target).toBeDefined()
      expect(target?.read).toBe("read:hr-certification")
      expect(target?.write).toBe("update:hr-certification")

      // The existence check is a single org-scoped select; a stub
      // query builder proves the wiring without a database. The
      // real query runs in the attachment module's own tests.
      const stubDb = (rows: { id: string }[]) =>
        ({
          select: () => ({
            from: () => ({ where: async () => rows }),
          }),
        }) as never
      const orgId = randomUUID()
      const certificationId = randomUUID()
      await expect(
        target?.exists(stubDb([{ id: certificationId }]), orgId, certificationId)
      ).resolves.toBe(true)
      await expect(
        target?.exists(stubDb([]), orgId, certificationId)
      ).resolves.toBe(false)
    })
  })

  /* ----------------------------------------------------------------- canDisable */
  describe("canDisable (D-TRN-12)", () => {
    it("blocks on future sessions, enrolled-on-future and pending reminders; history never blocks", async () => {
      const courseId = randomUUID()
      const futureSessionId = randomUUID()
      const t = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({
            id: futureSessionId,
            courseId,
            status: "SCHEDULED",
            startsAt: new Date("2026-02-01T09:00:00Z"),
            endsAt: new Date("2026-02-01T11:00:00Z"),
          }),
          makeTrainingSessionRow({
            id: randomUUID(),
            courseId,
            status: "COMPLETED",
            startsAt: new Date("2025-02-01T09:00:00Z"),
            endsAt: new Date("2025-02-01T11:00:00Z"),
          }),
        ],
        enrollments: [
          makeEnrollmentRow({
            id: randomUUID(),
            sessionId: futureSessionId,
            employeeId: randomUUID(),
            status: "ENROLLED",
          }),
        ],
        reminders: [
          makeCertificationReminderRow({
            id: randomUUID(),
            certificationId: randomUUID(),
            employeeId: randomUUID(),
            status: "PENDING",
          }),
          makeCertificationReminderRow({
            id: randomUUID(),
            certificationId: randomUUID(),
            employeeId: randomUUID(),
            status: "SENT",
          }),
        ],
      })
      own(t)

      const blocked = await canDisableTraining(t.fake.deps, t.orgId)
      expect(blocked.allowed).toBe(false)
      expect(blocked.blockers.map((b) => b.code).sort()).toEqual([
        TrainingErrorCode.HR_TRAINING_HAS_ACTIVE_ENROLLMENTS,
        TrainingErrorCode.HR_TRAINING_HAS_FUTURE_SESSIONS,
        TrainingErrorCode.HR_TRAINING_HAS_PENDING_REMINDERS,
      ])

      const historyOnly = buildHarness({
        courses: [makeCourseRow({ id: courseId })],
        sessions: [
          makeTrainingSessionRow({
            id: randomUUID(),
            courseId,
            status: "COMPLETED",
            startsAt: new Date("2025-02-01T09:00:00Z"),
            endsAt: new Date("2025-02-01T11:00:00Z"),
          }),
        ],
      })
      own(historyOnly)
      const allowed = await canDisableTraining(
        historyOnly.fake.deps,
        historyOnly.orgId
      )
      expect(allowed).toEqual({ allowed: true, blockers: [] })
    })
  })
})
