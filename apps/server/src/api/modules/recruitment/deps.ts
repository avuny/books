import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import {
  asUserIdsScopeResolver,
  hrScopeResolver,
} from "../hr-security/index.js"
import { getOrgStructureRepository } from "../org-structure/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import { createApplicantRepository } from "./applicant.repository.js"
import { createApplicantService } from "./applicant.service.js"
import { createApplicationRepository } from "./application.repository.js"
import { createApplicationService } from "./application.service.js"
import { createInterviewRepository } from "./interview.repository.js"
import { createInterviewService } from "./interview.service.js"
import { createJobOpeningRepository } from "./opening.repository.js"
import { createJobOpeningService } from "./opening.service.js"
import { createOfferRepository } from "./offer.repository.js"
import { createOfferService } from "./offer.service.js"
import { canDisableRecruitment } from "./recruitment.can-disable.js"
import type {
  ApplicantRepository,
  ApplicantService,
  ApplicationRepository,
  ApplicationService,
  CanDisableResult,
  EmployeePort,
  InterviewRepository,
  InterviewService,
  JobOpeningRepository,
  JobOpeningService,
  ModuleGate,
  OfferRepository,
  OfferService,
  PositionPort,
  RecruitmentServiceDeps,
} from "./recruitment.types.js"

let _jobOpeningRepo: JobOpeningRepository | undefined
let _applicantRepo: ApplicantRepository | undefined
let _applicationRepo: ApplicationRepository | undefined
let _interviewRepo: InterviewRepository | undefined
let _offerRepo: OfferRepository | undefined
let _jobOpeningService: JobOpeningService | undefined
let _applicantService: ApplicantService | undefined
let _applicationService: ApplicationService | undefined
let _interviewService: InterviewService | undefined
let _offerService: OfferService | undefined

export function getJobOpeningRepository(): JobOpeningRepository {
  if (!_jobOpeningRepo) {
    _jobOpeningRepo = createJobOpeningRepository({ db })
  }
  return _jobOpeningRepo
}

export function getApplicantRepository(): ApplicantRepository {
  if (!_applicantRepo) {
    _applicantRepo = createApplicantRepository({ db })
  }
  return _applicantRepo
}

export function getApplicationRepository(): ApplicationRepository {
  if (!_applicationRepo) {
    _applicationRepo = createApplicationRepository({ db })
  }
  return _applicationRepo
}

export function getInterviewRepository(): InterviewRepository {
  if (!_interviewRepo) {
    _interviewRepo = createInterviewRepository({ db })
  }
  return _interviewRepo
}

export function getOfferRepository(): OfferRepository {
  if (!_offerRepo) {
    _offerRepo = createOfferRepository({ db })
  }
  return _offerRepo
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
 * Employee boundary for hire (D-REC-8). The recruitment service never
 * writes employee tables; it only asks the employee service to create
 * a DRAFT employee. The employee service checks `create:hr-employee`
 * itself, so the hire actor needs both `update:hr-application` and
 * `create:hr-employee`. Dynamic import: the employee module does not
 * statically import the recruitment module, but the port is only
 * needed at hire time — same shape as lead's campaign port.
 */
const employeePort: EmployeePort = {
  async createDraftEmployee(actorId, orgId, input) {
    const { getEmployeeService: getService } = await import(
      "../employee/deps.js"
    )
    const result = await getService().create(actorId, orgId, input)
    if (!result.success) {
      return {
        ok: false,
        reason: "employee_create_failed",
        message: result.msg,
      }
    }
    return {
      ok: true,
      employeeId: result.data.id,
      employee: result.data,
    }
  },
}

/**
 * Position boundary for opening creation (D-REC-1). The recruitment
 * service never queries org-structure tables; it only asks whether
 * the position exists in the organization.
 */
const positionPort: PositionPort = {
  async findPosition(orgId, positionId) {
    const row = await getOrgStructureRepository().findPositionById(
      orgId,
      positionId
    )
    return row ? { id: row.id } : null
  },
}

function getDeps(): RecruitmentServiceDeps {
  return {
    jobOpenings: getJobOpeningRepository(),
    applicants: getApplicantRepository(),
    applications: getApplicationRepository(),
    interviews: getInterviewRepository(),
    offers: getOfferRepository(),
    permissions: getPermissionChecker(),
    activityLog: activityLogService,
    modules: moduleGate,
    employee: employeePort,
    position: positionPort,
    scope: asUserIdsScopeResolver(hrScopeResolver),
  }
}

export function getJobOpeningService(): JobOpeningService {
  if (!_jobOpeningService) {
    _jobOpeningService = createJobOpeningService(getDeps())
  }
  return _jobOpeningService
}

export function getApplicantService(): ApplicantService {
  if (!_applicantService) {
    _applicantService = createApplicantService(getDeps())
  }
  return _applicantService
}

export function getApplicationService(): ApplicationService {
  if (!_applicationService) {
    _applicationService = createApplicationService(getDeps())
  }
  return _applicationService
}

export function getInterviewService(): InterviewService {
  if (!_interviewService) {
    _interviewService = createInterviewService(getDeps())
  }
  return _interviewService
}

export function getOfferService(): OfferService {
  if (!_offerService) {
    _offerService = createOfferService(getDeps())
  }
  return _offerService
}

/** `canDisable(orgId)` for the feature-switch API (R12). */
export async function getRecruitmentCanDisable(
  orgId: string
): Promise<CanDisableResult> {
  return canDisableRecruitment(getDeps(), orgId)
}

export const jobOpeningRepository = new Proxy({} as JobOpeningRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getJobOpeningRepository() as any)[prop]
  },
})

export const applicantRepository = new Proxy({} as ApplicantRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getApplicantRepository() as any)[prop]
  },
})

export const applicationRepository = new Proxy({} as ApplicationRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getApplicationRepository() as any)[prop]
  },
})

export const interviewRepository = new Proxy({} as InterviewRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getInterviewRepository() as any)[prop]
  },
})

export const offerRepository = new Proxy({} as OfferRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getOfferRepository() as any)[prop]
  },
})

export const jobOpeningService = new Proxy({} as JobOpeningService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getJobOpeningService() as any)[prop]
  },
})

export const applicantService = new Proxy({} as ApplicantService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getApplicantService() as any)[prop]
  },
})

export const applicationService = new Proxy({} as ApplicationService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getApplicationService() as any)[prop]
  },
})

export const interviewService = new Proxy({} as InterviewService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getInterviewService() as any)[prop]
  },
})

export const offerService = new Proxy({} as OfferService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getOfferService() as any)[prop]
  },
})
