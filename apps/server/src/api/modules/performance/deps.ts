import { and, eq, isNull } from "drizzle-orm"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import { db } from "../../db.js"
import { hrEmployees } from "@avuny/db"
import { activityLogService } from "../activity-log/index.js"
import { getEmployeeRepository } from "../employee/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import { createGoalRepository } from "./goal.repository.js"
import { createGoalService } from "./goal.service.js"
import {
  createReviewCycleRepository,
  createReviewTemplateRepository,
} from "./review-cycle.repository.js"
import { createReviewCycleService } from "./review-cycle.service.js"
import {
  createFeedbackRequestRepository,
  createReviewRepository,
  createReviewRevisionRepository,
} from "./review.repository.js"
import { createReviewService } from "./review.service.js"
import { canDisablePerformance } from "./performance.can-disable.js"
import type {
  CanDisableResult,
  EmployeePort,
  FeedbackRequestRepository,
  GoalRepository,
  GoalService,
  ModuleGate,
  PerformanceScopeResolver,
  PerformanceSettingsPort,
  ReviewCycleRepository,
  ReviewCycleService,
  ReviewRepository,
  ReviewRevisionRepository,
  ReviewService,
  ReviewTemplateRepository,
} from "./performance.types.js"

let _goalRepo: GoalRepository | undefined
let _cycleRepo: ReviewCycleRepository | undefined
let _templateRepo: ReviewTemplateRepository | undefined
let _reviewRepo: ReviewRepository | undefined
let _feedbackRepo: FeedbackRequestRepository | undefined
let _revisionRepo: ReviewRevisionRepository | undefined
let _goalService: GoalService | undefined
let _cycleService: ReviewCycleService | undefined
let _reviewService: ReviewService | undefined

export function getGoalRepository(): GoalRepository {
  if (!_goalRepo) {
    _goalRepo = createGoalRepository({ db })
  }
  return _goalRepo
}

export function getReviewCycleRepository(): ReviewCycleRepository {
  if (!_cycleRepo) {
    _cycleRepo = createReviewCycleRepository({ db })
  }
  return _cycleRepo
}

export function getReviewTemplateRepository(): ReviewTemplateRepository {
  if (!_templateRepo) {
    _templateRepo = createReviewTemplateRepository({ db })
  }
  return _templateRepo
}

export function getReviewRepository(): ReviewRepository {
  if (!_reviewRepo) {
    _reviewRepo = createReviewRepository({ db })
  }
  return _reviewRepo
}

export function getFeedbackRequestRepository(): FeedbackRequestRepository {
  if (!_feedbackRepo) {
    _feedbackRepo = createFeedbackRequestRepository({ db })
  }
  return _feedbackRepo
}

export function getReviewRevisionRepository(): ReviewRevisionRepository {
  if (!_revisionRepo) {
    _revisionRepo = createReviewRevisionRepository({ db })
  }
  return _revisionRepo
}

/** Dashboard-pattern module gate: entitlement snapshot module states. */
const moduleGate: ModuleGate = {
  async getModuleStates(orgId) {
    const snapshot = await getEntitlementSnapshot(db, orgId)
    return Object.fromEntries(
      Object.entries(snapshot.modules).map(([key, value]) => [key, value.state])
    ) as Partial<Record<ProductModuleKey, ModuleState>>
  },
}

/**
 * Employee boundary (D-EMP-1). The performance service never writes
 * employee tables; it only reads the employee row through the
 * employee repository (the position-port pattern from recruitment:
 * a repository read, not a permission-checked service call).
 *
 * `findDirectReportIds` has no employee-repository method to call,
 * so it runs the same one-level `manager_id` query the leave
 * repository hosts (`leave.repository.ts`: `findDirectReportIds`)
 * directly against `hrEmployees` here, behind the port — the service
 * never touches the employee table itself. One level only (D-PERF-9).
 */
const employeePort: EmployeePort = {
  async findEmployee(orgId, employeeId) {
    const row = await getEmployeeRepository().findById(orgId, employeeId)
    if (!row) return null
    return { id: row.id, status: row.status as EmployeeStatus }
  },
  async findEmployeeByUserId(orgId, userId) {
    const row = await getEmployeeRepository().findByUserId(orgId, userId)
    if (!row) return null
    return { id: row.id, status: row.status as EmployeeStatus }
  },
  async findEmployeeNames(orgId, employeeIds) {
    const rows = await getEmployeeRepository().findByIds(orgId, employeeIds)
    return new Map(
      rows.map((row) => [
        row.id,
        `${row.firstNameEn} ${row.lastNameEn}`,
      ])
    )
  },
  async findDirectReportIds(orgId, managerEmployeeId) {
    const rows = await db
      .select({ id: hrEmployees.id })
      .from(hrEmployees)
      .where(
        and(
          eq(hrEmployees.orgId, orgId),
          isNull(hrEmployees.deletedAt),
          eq(hrEmployees.managerId, managerEmployeeId)
        )
      )
    return rows.map((r) => r.id)
  },
}

/**
 * Settings boundary (D-PERF-7). The R3 minimum-responder count is an
 * organisation setting
 * (`hr_performance.anonymous_feedback_min_responders`, same settings
 * surface as D-REC-6), but no settings read exists in code — the
 * storage surface is unresolved, so this port returns null until the
 * settings owner lands the read. Null means "unset": anonymous
 * aggregates are not shown at all. The service only depends on the
 * port, so wiring the real read touches this file alone.
 */
const settingsPort: PerformanceSettingsPort = {
  async getAnonymousFeedbackMinResponders(_orgId) {
    return null
  },
}

/**
 * Scope resolution (D-EMP-8 pattern). Default: every actor holding the
 * permission resolves to "all". No scoped grants exist yet — #464
 * (D-HR-22) owns the role grants that will make "direct-reports" and
 * "own" live, at which point this resolver is replaced with one that
 * reads the actor's grants and linked employee row. The service only
 * depends on the `PerformanceScopeResolver` port, so the swap touches
 * this file alone.
 */
const defaultScopeResolver: PerformanceScopeResolver = {
  async resolve(_actorId) {
    return { scope: "all", employeeId: null }
  },
}

const clock = { now: () => new Date() }

function getDeps() {
  return {
    goals: getGoalRepository(),
    cycles: getReviewCycleRepository(),
    templates: getReviewTemplateRepository(),
    reviews: getReviewRepository(),
    feedback: getFeedbackRequestRepository(),
    revisions: getReviewRevisionRepository(),
    permissions: getPermissionChecker(),
    activityLog: activityLogService,
    modules: moduleGate,
    employee: employeePort,
    settings: settingsPort,
    scope: defaultScopeResolver,
    clock,
  }
}

export function getGoalService(): GoalService {
  if (!_goalService) {
    _goalService = createGoalService(getDeps())
  }
  return _goalService
}

export function getReviewCycleService(): ReviewCycleService {
  if (!_cycleService) {
    _cycleService = createReviewCycleService(getDeps())
  }
  return _cycleService
}

export function getReviewService(): ReviewService {
  if (!_reviewService) {
    _reviewService = createReviewService(getDeps())
  }
  return _reviewService
}

/** `canDisable(orgId)` for the feature-switch API (SPEC §2). */
export async function getPerformanceCanDisable(
  orgId: string
): Promise<CanDisableResult> {
  return canDisablePerformance(getDeps(), orgId)
}

export const goalRepository = new Proxy({} as GoalRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getGoalRepository() as any)[prop]
  },
})

export const reviewCycleRepository = new Proxy(
  {} as ReviewCycleRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getReviewCycleRepository() as any)[prop]
    },
  }
)

export const reviewTemplateRepository = new Proxy(
  {} as ReviewTemplateRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getReviewTemplateRepository() as any)[prop]
    },
  }
)

export const reviewRepository = new Proxy({} as ReviewRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getReviewRepository() as any)[prop]
  },
})

export const feedbackRequestRepository = new Proxy(
  {} as FeedbackRequestRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getFeedbackRequestRepository() as any)[prop]
    },
  }
)

export const reviewRevisionRepository = new Proxy(
  {} as ReviewRevisionRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getReviewRevisionRepository() as any)[prop]
    },
  }
)

export const goalService = new Proxy({} as GoalService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getGoalService() as any)[prop]
  },
})

export const reviewCycleService = new Proxy({} as ReviewCycleService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getReviewCycleService() as any)[prop]
  },
})

export const reviewService = new Proxy({} as ReviewService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getReviewService() as any)[prop]
  },
})
