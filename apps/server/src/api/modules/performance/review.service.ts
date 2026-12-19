import { fail, ok, type Result } from "@avuny/utils"
import {
  PERFORMANCE_AUDIT_EVENTS,
  PerformanceErrorCode,
  type CloseReviewInput,
  type CreateFeedbackRequestInput,
  type CreateReviewInput,
  type FeedbackRequestDto,
  type FeedbackRequestOffsetListQuery,
  type FeedbackRequestOffsetListResponse,
  type ReviewDto,
  type ReviewOffsetListQuery,
  type ReviewOffsetListResponse,
  type ReviewRatingScale,
  type ReviewRevisionOffsetListQuery,
  type ReviewRevisionOffsetListResponse,
  type ReviewSectionResponse,
  type ReviewTemplateSection,
  type UpdateFeedbackRequestInput,
  type UpdateReviewInput,
} from "@avuny/contracts/performance"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { PERFORMANCE_PERMISSIONS as P } from "./performance.permissions.js"
import type { ReviewPatch } from "./review.repository.js"
import type { FeedbackRequestPatch } from "./review.repository.js"
import {
  toFeedbackRequestDto,
  toReviewDto,
  toReviewRevisionDto,
} from "./performance.mapper.js"
import {
  canCloseReview,
  canCreateFeedbackRequest,
  canDeleteFeedbackRequest,
  canDeleteReview,
  canMoveReviewStatus,
  canRespondFeedback,
  employeeCanStartReview,
  feedbackAggregateVisible,
  isCycleClosed,
  isReviewClosed,
  ratingWithinScale,
  reviewSectionKeysValid,
  weightsSumToClose,
} from "./performance.rules.js"
import type { PerformanceServiceDeps } from "./performance.types.js"

type Code = PerformanceErrorCode | RoleErrorCode

type Failure = { ok: false; error: Code; msg: string }

type Outcome<T> = { ok: true; value: T } | Failure

const stop = (error: Code, msg: string): Failure => ({
  ok: false as const,
  error,
  msg,
})

const forbidden = (): Failure => ({
  ok: false as const,
  error: RoleErrorCode.ROLE_PERMISSION_DENIED,
  msg: "You do not have permission to perform this action",
})

const moduleDisabled = (): Failure => ({
  ok: false as const,
  error: PerformanceErrorCode.HR_PERFORMANCE_MODULE_DISABLED,
  msg: "Performance is disabled for this organization",
})

const reviewNotFound = (): Failure => ({
  ok: false as const,
  error: PerformanceErrorCode.HR_REVIEW_NOT_FOUND,
  msg: "Review not found",
})

const feedbackNotFound = (): Failure => ({
  ok: false as const,
  error: PerformanceErrorCode.HR_FEEDBACK_NOT_FOUND,
  msg: "Feedback request not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Resolved scope for employee-owned rows (D-PERF-9). Reviews carry an
 * employeeId, so "own" / "direct-reports" resolve to employee id sets.
 * Reads add a `read_all:hr-review` bypass on top of this resolver;
 * writes do not (read_all is a read bypass only).
 */
type EmployeeScopeFilter =
  | { kind: "all" }
  | { kind: "employee"; employeeIds: string[] }
  | { kind: "none" }

export function createReviewService(deps: PerformanceServiceDeps) {
  const reviews = deps.reviews
  const cycles = deps.cycles
  const templates = deps.templates
  const goals = deps.goals
  const feedback = deps.feedback
  const revisions = deps.revisions

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (lead precedent, LP0: no requireModule
   * helper exists). Permission is checked BEFORE the gate. Reads are
   * not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_performance"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  const now = (): Date => deps.clock?.now() ?? new Date()

  /**
   * Scope filter for list/get (D-EMP-8 pattern). The live resolver
   * (#464) reads `hr_scope` grants; no scope grant resolves to "own".
   */
  const resolveEmployeeScope = async (
    actorId: string,
    orgId: string
  ): Promise<EmployeeScopeFilter> => {
    const resolved = await deps.scope.resolve(actorId, orgId)
    const scope = resolved.scope
    if (scope === "all") return { kind: "all" }
    // The resolver is authoritative: employeeId null means unlinked
    // or an explicit deny of scope_own (#464), so there is no
    // findEmployeeByUserId fallback — that would resurrect the
    // denied actor's own rows.
    const employeeId = resolved.employeeId
    if (!employeeId) return { kind: "none" }
    if (scope === "own") return { kind: "employee", employeeIds: [employeeId] }
    const directReports = await deps.employee.findDirectReportIds(
      orgId,
      employeeId
    )
    return {
      kind: "employee",
      employeeIds: [employeeId, ...directReports],
    }
  }

  const isEmployeeVisible = (
    filter: EmployeeScopeFilter,
    employeeId: string
  ): boolean => {
    if (filter.kind === "all") return true
    if (filter.kind === "none") return false
    return filter.employeeIds.includes(employeeId)
  }

  /**
   * Read visibility for one review (D-PERF-9): the reviewee, the
   * direct manager, or any actor holding `read_all:hr-review` (HR).
   * A non-visible actor gets scope→404, not a masked DTO (employee
   * `get()` precedent).
   */
  const isReviewVisible = async (
    actorId: string,
    orgId: string,
    reviewEmployeeId: string
  ): Promise<boolean> => {
    if (await can(actorId, P.REVIEW_READ_ALL, orgId)) return true
    const scope = await resolveEmployeeScope(actorId, orgId)
    return isEmployeeVisible(scope, reviewEmployeeId)
  }

  /**
   * Employee display names for a page of rows: one port call, no N+1.
   * The DTO carries the name so the web never joins it from a roster
   * page (002 review 7604287714).
   */
  const employeeNames = async (
    orgId: string,
    employeeIds: readonly string[]
  ): Promise<Map<string, string>> =>
    deps.employee.findEmployeeNames(orgId, [...new Set(employeeIds)])

  const employeeName = async (
    orgId: string,
    employeeId: string
  ): Promise<string | null> =>
    (await employeeNames(orgId, [employeeId])).get(employeeId) ?? null

  /**
   * R3 response visibility (D-PERF-7) for one feedback row. A
   * non-anonymous response is always shown (named feedback,
   * interview-feedback precedent). An anonymous response is shown
   * only when the submitted anonymous responder count reaches the org
   * setting; an unset setting (or a count below it) hides the
   * response and exposes no count (AC3).
   */
  const includeResponseFor = async (
    orgId: string,
    reviewId: string,
    isAnonymous: boolean
  ): Promise<boolean> => {
    if (!isAnonymous) return true
    const min = await deps.settings?.getAnonymousFeedbackMinResponders(orgId)
    const count = await feedback.countSubmittedAnonymous(orgId, reviewId)
    return feedbackAggregateVisible(count, min ?? null)
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateReviewInput
  ): Promise<Result<ReviewDto, Code>> {
    if (!(await can(actorId, P.REVIEW_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const cycle = await cycles.findById(orgId, input.cycleId)
    if (!cycle) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_CYCLE_NOT_FOUND,
        msg: "Review cycle not found",
      })
    }
    if (isCycleClosed(cycle.status)) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_INVALID_STATE,
        msg: "This review cannot change in its current state",
      })
    }

    const employee = await deps.employee.findEmployee(orgId, input.employeeId)
    if (!employee) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }
    if (!employeeCanStartReview(employee.status)) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_INVALID_STATE,
        msg: "This employee cannot start a new review",
      })
    }
    // Creating for an employee outside the actor's scope is a scope
    // denial (403): there is no row yet to answer 404 for.
    const scope = await resolveEmployeeScope(actorId, orgId)
    if (!isEmployeeVisible(scope, input.employeeId)) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_FORBIDDEN,
        msg: "You do not have permission to perform this review action",
      })
    }

    // Resolve the template: an explicitly supplied template must exist
    // in this cycle; otherwise the review inherits the cycle's own
    // template (the template belongs on the cycle, #1349).
    let template = null as Awaited<
      ReturnType<typeof templates.findByIdAnyCycle>
    >
    if (input.templateId) {
      template = await templates.findById(orgId, input.cycleId, input.templateId)
      if (!template) {
        return fail({
          error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_NOT_FOUND,
          msg: "Review template not found",
        })
      }
    } else if (cycle.templateId) {
      template = await templates.findByIdAnyCycle(orgId, cycle.templateId)
    }
    if (template && !template.isActive) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_INVALID_STATE,
        msg: "An inactive template cannot start new reviews",
      })
    }
    // #1349: a review with no template has no rating scale and can
    // never be rated, so refuse creation here — with the remedy
    // named — instead of letting the first rating save fail with a
    // state error that explains nothing. This also covers a cycle
    // whose template pointer dangles (soft reference to a deleted
    // template): the remedy is the same.
    if (!template) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_REQUIRED,
        msg: "This review cycle has no template yet, so a review in it would have no rating scale. Add a template to the cycle and set it as the cycle's template, then start the review.",
      })
    }

    // Snapshot the template's sections and rating scale into the review
    // row, so later template edits never rewrite a running review
    // (design-package note).
    const sections = template.sections as ReviewTemplateSection[]
    const snapshotSections: ReviewSectionResponse[] = sections.map((s) => ({
      key: s.key,
      title: s.title,
      text: null,
      rating: null,
    }))
    const ratingScale = template.ratingScale as ReviewRatingScale

    const row = await reviews.transaction(async (tx) => {
      return reviews.insert(
        orgId,
        {
          cycleId: input.cycleId,
          employeeId: input.employeeId,
          templateId: template.id,
          status: "DRAFT",
          selfSections: snapshotSections,
          managerSections: snapshotSections,
          ratingScale,
          finalRating: null,
          submittedAt: null,
          reviewedAt: null,
          closedAt: null,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toReviewDto(row, await employeeName(orgId, row.employeeId))
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CREATED,
      dto.id
    )
    return ok({ data: dto, msg: "Review created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ReviewDto, Code>> {
    if (!(await can(actorId, P.REVIEW_READ, orgId)))
      return toFailure(forbidden())

    const row = await reviews.findById(orgId, id)
    if (!row) return toFailure(reviewNotFound())
    if (!(await isReviewVisible(actorId, orgId, row.employeeId)))
      return toFailure(reviewNotFound())
    return ok({
      data: toReviewDto(row, await employeeName(orgId, row.employeeId)),
      msg: "Review retrieved",
    })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: ReviewOffsetListQuery
  ): Promise<Result<ReviewOffsetListResponse, Code>> {
    if (!(await can(actorId, P.REVIEW_LIST, orgId)))
      return toFailure(forbidden())

    // `read_all:hr-review` sees all reviews regardless of scope.
    const readAll = await can(actorId, P.REVIEW_READ_ALL, orgId)
    const scope = readAll
      ? ({ kind: "all" } as EmployeeScopeFilter)
      : await resolveEmployeeScope(actorId, orgId)
    if (scope.kind === "none") {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Reviews retrieved",
      })
    }
    // An actor asking for another employee's reviews gets an empty
    // page, never a 403 that leaks whether rows exist.
    if (
      scope.kind === "employee" &&
      query.employeeId &&
      !scope.employeeIds.includes(query.employeeId)
    ) {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Reviews retrieved",
      })
    }
    const { rows, total } = await reviews.list(orgId, {
      cycleId: query.cycleId,
      employeeId: query.employeeId,
      status: query.status,
      employeeIds:
        scope.kind === "employee" ? scope.employeeIds : undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const names = await employeeNames(
      orgId,
      rows.map((r) => r.employeeId)
    )
    return ok({
      data: {
        items: rows.map((r) => toReviewDto(r, names.get(r.employeeId) ?? null)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Reviews retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateReviewInput
  ): Promise<Result<ReviewDto, Code>> {
    if (!(await can(actorId, P.REVIEW_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)

    const row = await reviews.transaction(async (tx) => {
      const existing = await reviews.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId)) return "hidden" as const
      if (isReviewClosed(existing.status)) return "closed" as const
      const cycle = await cycles.findById(orgId, existing.cycleId, tx)
      if (cycle && isCycleClosed(cycle.status)) return "closed" as const

      const scale = existing.ratingScale as ReviewRatingScale | null
      // #1349 legacy rows: a review created before template-required
      // creation may have no scale. A rating against it refuses with
      // the cause named, not a bare state error.
      const wantsRating =
        (input.finalRating !== undefined && input.finalRating !== null) ||
        [...(input.selfSections ?? []), ...(input.managerSections ?? [])].some(
          (s) => s.rating !== null && s.rating !== undefined
        )
      if (wantsRating && scale === null) return "no-scale" as const
      const patch: ReviewPatch = {}
      if (input.selfSections !== undefined) {
        const snapshotKeys = (
          existing.selfSections as ReviewSectionResponse[]
        ).map((s) => s.key)
        if (
          !reviewSectionKeysValid(
            input.selfSections.map((s) => s.key),
            snapshotKeys
          )
        )
          return "bad-sections" as const
        for (const section of input.selfSections) {
          if (!ratingWithinScale(section.rating, scale))
            return "bad-rating" as const
        }
        patch.selfSections = input.selfSections
      }
      if (input.managerSections !== undefined) {
        const snapshotKeys = (
          existing.managerSections as ReviewSectionResponse[]
        ).map((s) => s.key)
        if (
          !reviewSectionKeysValid(
            input.managerSections.map((s) => s.key),
            snapshotKeys
          )
        )
          return "bad-sections" as const
        for (const section of input.managerSections) {
          if (!ratingWithinScale(section.rating, scale))
            return "bad-rating" as const
        }
        patch.managerSections = input.managerSections
      }
      if (input.finalRating !== undefined) {
        if (!ratingWithinScale(input.finalRating, scale))
          return "bad-rating" as const
        patch.finalRating = input.finalRating
      }
      if (input.status !== undefined) {
        if (!canMoveReviewStatus(existing.status, input.status))
          return "bad-transition" as const
        patch.status = input.status
        if (existing.status !== input.status) {
          if (input.status === "SUBMITTED") patch.submittedAt = now()
          if (input.status === "REVIEWED") patch.reviewedAt = now()
        }
      }
      return reviews.update(orgId, id, patch, tx)
    })
    if (row === null) return toFailure(reviewNotFound())
    if (row === "hidden") return toFailure(reviewNotFound())
    if (row === "no-scale") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_TEMPLATE_REQUIRED,
        msg: "This review has no rating scale because its cycle had no template when it was created, so ratings cannot be saved. Start a new review once the cycle has a template.",
      })
    }
    if (
      row === "closed" ||
      row === "bad-transition" ||
      row === "bad-sections" ||
      row === "bad-rating"
    ) {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_INVALID_STATE,
        msg: "This review cannot change in its current state",
      })
    }

    const dto = toReviewDto(row, await employeeName(orgId, row.employeeId))
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Review updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.REVIEW_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)

    const row = await reviews.transaction(async (tx) => {
      const existing = await reviews.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId)) return "hidden" as const
      const cycle = await cycles.findById(orgId, existing.cycleId, tx)
      const cycleStatus = cycle?.status ?? "DRAFT"
      if (!canDeleteReview(existing.status, cycleStatus))
        return "bad-state" as const
      return reviews.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(reviewNotFound())
    if (row === "hidden") return toFailure(reviewNotFound())
    if (row === "bad-state") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_INVALID_STATE,
        msg: "This review cannot change in its current state",
      })
    }

    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_DELETED,
      id
    )
    return ok({ data: { id }, msg: "Review deleted" })
  }

  /* ----------------------------------------------------------------- close */

  async function close(
    actorId: string,
    orgId: string,
    id: string,
    _input: CloseReviewInput
  ): Promise<Result<ReviewDto, Code>> {
    if (!(await can(actorId, P.REVIEW_CLOSE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)

    const row = await reviews.transaction(async (tx) => {
      const existing = await reviews.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId)) return "hidden" as const
      if (!canCloseReview(existing.status)) return "bad-state" as const
      // R1 (D-PERF-13): the employee's goals in the cycle must sum to
      // 10000 bps before the review can close.
      const totalWeight = await goals.sumWeightsByEmployeeAndCycle(
        orgId,
        existing.employeeId,
        existing.cycleId,
        tx
      )
      if (!weightsSumToClose(totalWeight)) return "weights" as const
      return reviews.update(
        orgId,
        id,
        { status: "CLOSED", closedAt: now() },
        tx
      )
    })
    if (row === null) return toFailure(reviewNotFound())
    if (row === "hidden") return toFailure(reviewNotFound())
    if (row === "bad-state") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_INVALID_STATE,
        msg: "This review cannot change in its current state",
      })
    }
    if (row === "weights") {
      return fail({
        error: PerformanceErrorCode.HR_REVIEW_WEIGHTS_INCOMPLETE,
        msg: "The employee's goals in this cycle do not total 10000 basis points yet",
      })
    }

    const dto = toReviewDto(row, await employeeName(orgId, row.employeeId))
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_CLOSED,
      dto.id
    )
    return ok({ data: dto, msg: "Review closed" })
  }

  /* ------------------------------------------------------------ feedback */

  async function createFeedbackRequest(
    actorId: string,
    orgId: string,
    reviewId: string,
    input: CreateFeedbackRequestInput
  ): Promise<Result<FeedbackRequestDto, Code>> {
    if (!(await can(actorId, P.REVIEW_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const review = await reviews.findById(orgId, reviewId)
    if (!review) return toFailure(reviewNotFound())
    if (!(await isReviewVisible(actorId, orgId, review.employeeId)))
      return toFailure(reviewNotFound())
    if (!canCreateFeedbackRequest(review.status)) {
      return fail({
        error: PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE,
        msg: "This feedback request cannot change in its current state",
      })
    }

    const respondent = await deps.employee.findEmployee(
      orgId,
      input.respondentId
    )
    if (!respondent) {
      return fail({
        error: PerformanceErrorCode.HR_FEEDBACK_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }

    const row = await feedback.transaction(async (tx) => {
      return feedback.insert(
        orgId,
        {
          reviewId,
          respondentId: input.respondentId,
          isAnonymous: input.isAnonymous ?? true,
          status: "INVITED",
          response: null,
          submittedAt: null,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toFeedbackRequestDto(
      row,
      await employeeName(orgId, row.respondentId),
      true
    )
    // Feedback requests have no registry resource and no audit event
    // of their own (D-PERF-1): the change is logged as a review update.
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_UPDATED,
      reviewId,
      { requestId: dto.id }
    )
    return ok({ data: dto, msg: "Feedback request created" })
  }

  async function getFeedbackRequest(
    actorId: string,
    orgId: string,
    reviewId: string,
    requestId: string
  ): Promise<Result<FeedbackRequestDto, Code>> {
    const review = await reviews.findById(orgId, reviewId)
    if (!review) return toFailure(reviewNotFound())
    const request = await feedback.findById(orgId, reviewId, requestId)
    // The respondent may read their own invitation without holding
    // `read:hr-review` (the invitation is the grant); anyone else
    // needs the review read permission and review visibility. A
    // non-visible actor gets scope→404 either way, so a missing
    // request under an invisible review never leaks the review.
    const actorEmployeeId =
      (await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ?? null
    const respondentSelf =
      request !== null &&
      actorEmployeeId !== null &&
      request.respondentId === actorEmployeeId
    const hasRead = await can(actorId, P.REVIEW_READ, orgId)
    const reviewVisible = await isReviewVisible(
      actorId,
      orgId,
      review.employeeId
    )
    if (!respondentSelf && !reviewVisible) return toFailure(reviewNotFound())
    if (!respondentSelf && !hasRead) return toFailure(forbidden())
    if (!request) return toFailure(feedbackNotFound())

    const includeResponse = await includeResponseFor(
      orgId,
      reviewId,
      request.isAnonymous
    )
    return ok({
      data: toFeedbackRequestDto(
        request,
        await employeeName(orgId, request.respondentId),
        includeResponse
      ),
      msg: "Feedback request retrieved",
    })
  }

  async function listFeedbackRequests(
    actorId: string,
    orgId: string,
    reviewId: string,
    query: FeedbackRequestOffsetListQuery
  ): Promise<Result<FeedbackRequestOffsetListResponse, Code>> {
    if (!(await can(actorId, P.REVIEW_LIST, orgId)))
      return toFailure(forbidden())

    const review = await reviews.findById(orgId, reviewId)
    if (!review) return toFailure(reviewNotFound())
    if (!(await isReviewVisible(actorId, orgId, review.employeeId)))
      return toFailure(reviewNotFound())

    const { rows, total } = await feedback.list(orgId, reviewId, {
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    const names = await employeeNames(
      orgId,
      rows.map((r) => r.respondentId)
    )
    // One threshold read for the page: anonymous responses hide or
    // show together (R3).
    const min =
      (await deps.settings?.getAnonymousFeedbackMinResponders(orgId)) ?? null
    const submittedAnonymous = await feedback.countSubmittedAnonymous(
      orgId,
      reviewId
    )
    return ok({
      data: {
        items: rows.map((r) =>
          toFeedbackRequestDto(
            r,
            names.get(r.respondentId) ?? null,
            !r.isAnonymous ||
              feedbackAggregateVisible(submittedAnonymous, min)
          )
        ),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Feedback requests retrieved",
    })
  }

  async function updateFeedbackRequest(
    actorId: string,
    orgId: string,
    reviewId: string,
    requestId: string,
    input: UpdateFeedbackRequestInput
  ): Promise<Result<FeedbackRequestDto, Code>> {
    const review = await reviews.findById(orgId, reviewId)
    if (!review) return toFailure(reviewNotFound())
    const request = await feedback.findById(orgId, reviewId, requestId)

    // Responding (a status or response in the PATCH) is authorised by
    // respondent identity, not by a permission key (D-PERF-6: only the
    // respondent submits). Any other edit needs `update:hr-review` and
    // review visibility.
    const isRespond =
      input.status !== undefined || input.response !== undefined
    const actorEmployeeId =
      (await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ?? null
    const respondentSelf =
      request !== null &&
      actorEmployeeId !== null &&
      request.respondentId === actorEmployeeId
    const hasUpdate = await can(actorId, P.REVIEW_UPDATE, orgId)
    const reviewVisible = await isReviewVisible(
      actorId,
      orgId,
      review.employeeId
    )
    if (!respondentSelf && !reviewVisible) return toFailure(reviewNotFound())
    if (!request) return toFailure(feedbackNotFound())
    if (isRespond && !respondentSelf) {
      return fail({
        error: PerformanceErrorCode.HR_FEEDBACK_FORBIDDEN,
        msg: "You do not have permission to perform this feedback action",
      })
    }
    if (!isRespond && !hasUpdate) return toFailure(forbidden())

    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // A CLOSED cycle is read-only (R2): no response or edit lands in
    // it, even for a request that is still INVITED.
    const cycle = await cycles.findById(orgId, review.cycleId)
    if (cycle && isCycleClosed(cycle.status)) {
      return fail({
        error: PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE,
        msg: "This feedback request cannot change in its current state",
      })
    }

    const patch: FeedbackRequestPatch = {}
    if (isRespond) {
      if (!canRespondFeedback(request.status)) {
        return fail({
          error: PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE,
          msg: "This feedback request cannot change in its current state",
        })
      }
      if (input.status !== undefined && input.status !== "SUBMITTED") {
        return fail({
          error: PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE,
          msg: "This feedback request cannot change in its current state",
        })
      }
      if (isReviewClosed(review.status)) {
        return fail({
          error: PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE,
          msg: "This feedback request cannot change in its current state",
        })
      }
      patch.status = "SUBMITTED"
      if (input.response !== undefined) patch.response = input.response
      patch.submittedAt = now()
    }
    if (input.isAnonymous !== undefined) patch.isAnonymous = input.isAnonymous

    // A non-respond edit (isAnonymous only) is refused once the
    // request is SUBMITTED: a submitted response is history.
    if (!isRespond && !canRespondFeedback(request.status)) {
      return fail({
        error: PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE,
        msg: "This feedback request cannot change in its current state",
      })
    }

    const row = await feedback.transaction(async (tx) => {
      const existing = await feedback.findById(orgId, reviewId, requestId, tx, {
        lock: true,
      })
      if (!existing) return null
      return feedback.update(orgId, reviewId, requestId, patch, tx)
    })
    if (!row) return toFailure(feedbackNotFound())

    const includeResponse = await includeResponseFor(
      orgId,
      reviewId,
      row.isAnonymous
    )
    const dto = toFeedbackRequestDto(
      row,
      await employeeName(orgId, row.respondentId),
      includeResponse
    )
    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_UPDATED,
      reviewId,
      { requestId: dto.id }
    )
    return ok({ data: dto, msg: "Feedback request updated" })
  }

  async function removeFeedbackRequest(
    actorId: string,
    orgId: string,
    reviewId: string,
    requestId: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.REVIEW_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const review = await reviews.findById(orgId, reviewId)
    if (!review) return toFailure(reviewNotFound())
    if (!(await isReviewVisible(actorId, orgId, review.employeeId)))
      return toFailure(reviewNotFound())
    const request = await feedback.findById(orgId, reviewId, requestId)
    if (!request) return toFailure(feedbackNotFound())
    if (!canDeleteFeedbackRequest(request.status)) {
      return fail({
        error: PerformanceErrorCode.HR_FEEDBACK_INVALID_STATE,
        msg: "This feedback request cannot change in its current state",
      })
    }

    const row = await feedback.transaction(async (tx) => {
      const existing = await feedback.findById(orgId, reviewId, requestId, tx, {
        lock: true,
      })
      if (!existing) return null
      return feedback.softDelete(orgId, reviewId, requestId, tx)
    })
    if (!row) return toFailure(feedbackNotFound())

    await audit(
      orgId,
      actorId,
      PERFORMANCE_AUDIT_EVENTS.REVIEW_UPDATED,
      reviewId,
      { requestId }
    )
    return ok({ data: { id: requestId }, msg: "Feedback request deleted" })
  }

  /* ------------------------------------------------------------ revisions */

  async function listRevisions(
    actorId: string,
    orgId: string,
    reviewId: string,
    query: ReviewRevisionOffsetListQuery
  ): Promise<Result<ReviewRevisionOffsetListResponse, Code>> {
    if (!(await can(actorId, P.REVIEW_LIST, orgId)))
      return toFailure(forbidden())

    const review = await reviews.findById(orgId, reviewId)
    if (!review) return toFailure(reviewNotFound())
    if (!(await isReviewVisible(actorId, orgId, review.employeeId)))
      return toFailure(reviewNotFound())

    const { rows, total } = await revisions.listRevisions(orgId, reviewId, {
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toReviewRevisionDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Review revisions retrieved",
    })
  }

  return {
    create,
    get,
    list,
    update,
    remove,
    close,
    createFeedbackRequest,
    getFeedbackRequest,
    listFeedbackRequests,
    updateFeedbackRequest,
    removeFeedbackRequest,
    listRevisions,
  }
}
