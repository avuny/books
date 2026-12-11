import { and, eq, isNull } from "drizzle-orm"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import { db } from "../../db.js"
import { hrEmployees, organizations } from "@avuny/db"
import { activityLogService } from "../activity-log/index.js"
import { getEmployeeRepository } from "../employee/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import { createCourseRepository } from "./course.repository.js"
import { createCourseService } from "./course.service.js"
import { createTrainingSessionRepository } from "./session.repository.js"
import { createTrainingSessionService } from "./session.service.js"
import { createEnrollmentRepository } from "./enrollment.repository.js"
import { createEnrollmentService } from "./enrollment.service.js"
import {
  createCertificationReminderRepository,
  createCertificationRepository,
} from "./certification.repository.js"
import { createCertificationService } from "./certification.service.js"
import { canDisableTraining } from "./training.can-disable.js"
import type {
  CanDisableResult,
  CertificationReminderRepository,
  CertificationRepository,
  CertificationService,
  CourseRepository,
  CourseService,
  EmployeePort,
  EnrollmentRepository,
  EnrollmentService,
  ModuleGate,
  OrganizationPort,
  TrainingScopeResolver,
  TrainingServiceDeps,
  TrainingSessionRepository,
  TrainingSessionService,
  TrainingSettingsPort,
} from "./training.types.js"

let _courseRepo: CourseRepository | undefined
let _sessionRepo: TrainingSessionRepository | undefined
let _enrollmentRepo: EnrollmentRepository | undefined
let _certificationRepo: CertificationRepository | undefined
let _reminderRepo: CertificationReminderRepository | undefined
let _courseService: CourseService | undefined
let _sessionService: TrainingSessionService | undefined
let _enrollmentService: EnrollmentService | undefined
let _certificationService: CertificationService | undefined

export function getCourseRepository(): CourseRepository {
  if (!_courseRepo) {
    _courseRepo = createCourseRepository({ db })
  }
  return _courseRepo
}

export function getTrainingSessionRepository(): TrainingSessionRepository {
  if (!_sessionRepo) {
    _sessionRepo = createTrainingSessionRepository({ db })
  }
  return _sessionRepo
}

export function getEnrollmentRepository(): EnrollmentRepository {
  if (!_enrollmentRepo) {
    _enrollmentRepo = createEnrollmentRepository({ db })
  }
  return _enrollmentRepo
}

export function getCertificationRepository(): CertificationRepository {
  if (!_certificationRepo) {
    _certificationRepo = createCertificationRepository({ db })
  }
  return _certificationRepo
}

export function getCertificationReminderRepository(): CertificationReminderRepository {
  if (!_reminderRepo) {
    _reminderRepo = createCertificationReminderRepository({ db })
  }
  return _reminderRepo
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
 * Employee boundary (D-EMP-1). The training service never writes
 * employee tables; it only reads the employee row through the
 * employee repository (the position-port pattern from recruitment:
 * a repository read, not a permission-checked service call).
 *
 * `findDirectReportIds` has no employee-repository method to call,
 * so it runs the same one-level `manager_id` query the leave
 * repository hosts (`leave.repository.ts`: `findDirectReportIds`)
 * directly against `hrEmployees` here, behind the port — the service
 * never touches the employee table itself. One level only (D-TRN-8).
 *
 * `findActiveEmployeeIds` pages the employee repository list
 * (status ACTIVE) until a short page, so the mandatory-gap
 * denominator (D-TRN-9) is complete without a new repository method.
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
      rows.map((row) => [row.id, `${row.firstNameEn} ${row.lastNameEn}`])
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
  async findActiveEmployeeIds(orgId) {
    const pageSize = 200
    const ids: string[] = []
    for (let page = 1; ; page += 1) {
      const { rows } = await getEmployeeRepository().list(orgId, {
        status: "ACTIVE",
        page,
        pageSize,
      })
      ids.push(...rows.map((r) => r.id))
      if (rows.length < pageSize) return ids
    }
  },
}

/**
 * Organization boundary: `organizations.timezone` (not null, default
 * "UTC", FK to the geo timezones table) defines "today" for
 * certification validity, the expiring list, mandatory gaps and the
 * reminder job (D-TRN-6, D-TRN-10, D-TRN-11). An unknown organization
 * resolves to "UTC" rather than failing the read.
 */
const organizationPort: OrganizationPort = {
  async getTimezone(orgId) {
    const [row] = await db
      .select({ timezone: organizations.timezone })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1)
    return row?.timezone ?? "UTC"
  },
}

/**
 * Settings boundary (D-TRN-11). Reminder lead times are an
 * organisation setting (`hr_training.reminder_lead_days`, same
 * settings surface as D-REC-6 / D-PERF-7), but no settings read
 * exists in code — the storage surface is unresolved, so this port
 * returns null until the settings owner lands the read. Null means
 * "unset": the service falls back to the org-editable default
 * [30, 7] days. The service only depends on this port, so wiring
 * the real read touches this file alone.
 */
const settingsPort: TrainingSettingsPort = {
  async getReminderLeadDays(_orgId) {
    return null
  },
}

/**
 * Scope resolution (D-EMP-8 pattern, D-TRN-8). Default: every actor
 * holding the permission resolves to "all". No scoped grants exist
 * yet — #464 (D-HR-22) owns the role grants that will make
 * "direct-reports" and "own" live, at which point this resolver is
 * replaced with one that reads the actor's grants and linked
 * employee row. The service only depends on the
 * `TrainingScopeResolver` port, so the swap touches this file alone.
 */
const defaultScopeResolver: TrainingScopeResolver = {
  async resolve(_actorId) {
    return { scope: "all", employeeId: null }
  },
}

const clock = { now: () => new Date() }

function getDeps(): TrainingServiceDeps {
  return {
    courses: getCourseRepository(),
    sessions: getTrainingSessionRepository(),
    enrollments: getEnrollmentRepository(),
    certifications: getCertificationRepository(),
    reminders: getCertificationReminderRepository(),
    permissions: getPermissionChecker(),
    activityLog: activityLogService,
    modules: moduleGate,
    employee: employeePort,
    organization: organizationPort,
    settings: settingsPort,
    scope: defaultScopeResolver,
    clock,
  }
}

export function getCourseService(): CourseService {
  if (!_courseService) {
    _courseService = createCourseService(getDeps())
  }
  return _courseService
}

export function getTrainingSessionService(): TrainingSessionService {
  if (!_sessionService) {
    _sessionService = createTrainingSessionService(getDeps())
  }
  return _sessionService
}

export function getEnrollmentService(): EnrollmentService {
  if (!_enrollmentService) {
    _enrollmentService = createEnrollmentService(getDeps())
  }
  return _enrollmentService
}

export function getCertificationService(): CertificationService {
  if (!_certificationService) {
    _certificationService = createCertificationService(getDeps())
  }
  return _certificationService
}

/** `canDisable(orgId)` for the feature-switch API (SPEC §2). */
export async function getTrainingCanDisable(
  orgId: string
): Promise<CanDisableResult> {
  return canDisableTraining(getDeps(), orgId)
}

export const courseRepository = new Proxy({} as CourseRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getCourseRepository() as any)[prop]
  },
})

export const trainingSessionRepository = new Proxy(
  {} as TrainingSessionRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getTrainingSessionRepository() as any)[prop]
    },
  }
)

export const enrollmentRepository = new Proxy({} as EnrollmentRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getEnrollmentRepository() as any)[prop]
  },
})

export const certificationRepository = new Proxy(
  {} as CertificationRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getCertificationRepository() as any)[prop]
    },
  }
)

export const certificationReminderRepository = new Proxy(
  {} as CertificationReminderRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getCertificationReminderRepository() as any)[prop]
    },
  }
)

export const courseService = new Proxy({} as CourseService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getCourseService() as any)[prop]
  },
})

export const trainingSessionService = new Proxy(
  {} as TrainingSessionService,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getTrainingSessionService() as any)[prop]
    },
  }
)

export const enrollmentService = new Proxy({} as EnrollmentService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getEnrollmentService() as any)[prop]
  },
})

export const certificationService = new Proxy({} as CertificationService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getCertificationService() as any)[prop]
  },
})
