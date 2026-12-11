import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { getEmployeeRepository } from "../employee/deps.js"
import { getExpensesRepository } from "../expenses/deps.js"
import { loanOutstandingMinor } from "../expenses/expenses.rules.js"
import { getLeaveRepository } from "../leave/deps.js"
import { createOrganizationRepository } from "../organization/organization.repository.js"
import { getPermissionChecker } from "../role/deps.js"
import {
  createAssetHandoverRepository,
  createChecklistInstanceItemRepository,
  createChecklistInstanceRepository,
} from "./checklist-instance.repository.js"
import { createChecklistInstanceService } from "./checklist-instance.service.js"
import {
  createChecklistTemplateItemRepository,
  createChecklistTemplateRepository,
} from "./checklist-template.repository.js"
import { createChecklistTemplateService } from "./checklist-template.service.js"
import {
  createFinalSettlementLineRepository,
  createFinalSettlementRepository,
} from "./final-settlement.repository.js"
import { createFinalSettlementService } from "./final-settlement.service.js"
import { canDisableOnboarding } from "./onboarding.can-disable.js"
import type {
  AssetHandoverRepository,
  CanDisableResult,
  ChecklistInstanceItemRepository,
  ChecklistInstanceRepository,
  ChecklistInstanceService,
  ChecklistTemplateItemRepository,
  ChecklistTemplateRepository,
  ChecklistTemplateService,
  EmployeePort,
  FinalSettlementLineRepository,
  FinalSettlementRepository,
  FinalSettlementService,
  ModuleGate,
  OnboardingScopeResolver,
  OrganizationPort,
  SettlementSourcePort,
} from "./onboarding.types.js"

let _templateRepo: ChecklistTemplateRepository | undefined
let _templateItemRepo: ChecklistTemplateItemRepository | undefined
let _instanceRepo: ChecklistInstanceRepository | undefined
let _instanceItemRepo: ChecklistInstanceItemRepository | undefined
let _handoverRepo: AssetHandoverRepository | undefined
let _settlementRepo: FinalSettlementRepository | undefined
let _settlementLineRepo: FinalSettlementLineRepository | undefined
let _templateService: ChecklistTemplateService | undefined
let _instanceService: ChecklistInstanceService | undefined
let _settlementService: FinalSettlementService | undefined

export function getChecklistTemplateRepository(): ChecklistTemplateRepository {
  if (!_templateRepo) {
    _templateRepo = createChecklistTemplateRepository({ db })
  }
  return _templateRepo
}

export function getChecklistTemplateItemRepository(): ChecklistTemplateItemRepository {
  if (!_templateItemRepo) {
    _templateItemRepo = createChecklistTemplateItemRepository({ db })
  }
  return _templateItemRepo
}

export function getChecklistInstanceRepository(): ChecklistInstanceRepository {
  if (!_instanceRepo) {
    _instanceRepo = createChecklistInstanceRepository({ db })
  }
  return _instanceRepo
}

export function getChecklistInstanceItemRepository(): ChecklistInstanceItemRepository {
  if (!_instanceItemRepo) {
    _instanceItemRepo = createChecklistInstanceItemRepository({ db })
  }
  return _instanceItemRepo
}

export function getAssetHandoverRepository(): AssetHandoverRepository {
  if (!_handoverRepo) {
    _handoverRepo = createAssetHandoverRepository({ db })
  }
  return _handoverRepo
}

export function getFinalSettlementRepository(): FinalSettlementRepository {
  if (!_settlementRepo) {
    _settlementRepo = createFinalSettlementRepository({ db })
  }
  return _settlementRepo
}

export function getFinalSettlementLineRepository(): FinalSettlementLineRepository {
  if (!_settlementLineRepo) {
    _settlementLineRepo = createFinalSettlementLineRepository({ db })
  }
  return _settlementLineRepo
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
 * Employee boundary (D-EMP-1). The onboarding service never writes
 * employee tables; it only reads the employee row through the
 * employee repository (the position-port pattern from recruitment:
 * a repository read, not a permission-checked service call).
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
}

/**
 * Organization boundary (H3). Only the timezone is read, so business
 * dates are "today in the organisation timezone, never UTC". The
 * organization module is `core`, so no module-deps declaration is
 * needed for this edge.
 */
const organizationPort: OrganizationPort = {
  async findOrganization(orgId) {
    const row = await createOrganizationRepository({ db }).findById({
      id: orgId,
    })
    if (!row) return null
    return { id: row.id, timeZone: row.timezone ?? null }
  },
}

/**
 * Settlement source boundary (D-ONB-1/D-ONB-4). Repository reads, not
 * permission-checked service calls: source validation is an internal
 * consistency check, not a user permission. The hr_onboarding entry
 * already declares the soft edges to hr_leave and hr_expenses, so
 * the module-deps test accepts these imports. Only GIVEN advances
 * and DISBURSED loans carry a recoverable balance (reader B §3).
 */
const sourcesPort: SettlementSourcePort = {
  async findLeaveType(orgId, leaveTypeId) {
    const row = await getLeaveRepository().findLeaveTypeById(orgId, leaveTypeId)
    return row ? { id: row.id } : null
  },
  async findLoan(orgId, loanId) {
    const repo = getExpensesRepository()
    const loan = await repo.findExpenseLoanById(orgId, loanId)
    if (!loan) return null
    if (loan.status !== "DISBURSED") {
      return { id: loan.id, outstandingMinor: "0" }
    }
    const installments = await repo.listLoanInstallmentsByLoanIds(orgId, [
      loanId,
    ])
    const paid = installments
      .filter((i) => i.status === "PAID")
      .map((i) => String(i.amountMinor))
    return {
      id: loan.id,
      outstandingMinor: loanOutstandingMinor(String(loan.principalMinor), paid),
    }
  },
  async findAdvance(orgId, advanceId) {
    const advance = await getExpensesRepository().findExpenseAdvanceById(
      orgId,
      advanceId
    )
    if (!advance) return null
    if (advance.status !== "GIVEN") {
      return { id: advance.id, outstandingMinor: "0" }
    }
    return {
      id: advance.id,
      outstandingMinor: (
        BigInt(advance.amountMinor) - BigInt(advance.settledAmountMinor)
      ).toString(),
    }
  },
}

/**
 * Scope resolution (D-EMP-8 pattern). Default: every actor holding the
 * permission resolves to "all". No scoped grants exist yet — #464
 * (D-HR-22) owns the role grants that will make "direct-reports" and
 * "own" live, at which point this resolver is replaced with one that
 * reads the actor's grants and linked employee row. The service only
 * depends on the `OnboardingScopeResolver` port, so the swap touches
 * this file alone.
 */
const defaultScopeResolver: OnboardingScopeResolver = {
  async resolve(actorId) {
    return { scope: "all", userIds: [actorId], employeeId: null }
  },
}

const clock = { now: () => new Date() }

function getDeps() {
  return {
    templates: getChecklistTemplateRepository(),
    templateItems: getChecklistTemplateItemRepository(),
    instances: getChecklistInstanceRepository(),
    instanceItems: getChecklistInstanceItemRepository(),
    handovers: getAssetHandoverRepository(),
    settlements: getFinalSettlementRepository(),
    settlementLines: getFinalSettlementLineRepository(),
    permissions: getPermissionChecker(),
    activityLog: activityLogService,
    modules: moduleGate,
    employee: employeePort,
    organization: organizationPort,
    sources: sourcesPort,
    scope: defaultScopeResolver,
    clock,
  }
}

export function getChecklistTemplateService(): ChecklistTemplateService {
  if (!_templateService) {
    _templateService = createChecklistTemplateService(getDeps())
  }
  return _templateService
}

export function getChecklistInstanceService(): ChecklistInstanceService {
  if (!_instanceService) {
    _instanceService = createChecklistInstanceService(getDeps())
  }
  return _instanceService
}

export function getFinalSettlementService(): FinalSettlementService {
  if (!_settlementService) {
    _settlementService = createFinalSettlementService(getDeps())
  }
  return _settlementService
}

/** `canDisable(orgId)` for the feature-switch API (SPEC §2). */
export async function getOnboardingCanDisable(
  orgId: string
): Promise<CanDisableResult> {
  return canDisableOnboarding(getDeps(), orgId)
}

export const checklistTemplateRepository = new Proxy(
  {} as ChecklistTemplateRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getChecklistTemplateRepository() as any)[prop]
    },
  }
)

export const checklistTemplateItemRepository = new Proxy(
  {} as ChecklistTemplateItemRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getChecklistTemplateItemRepository() as any)[prop]
    },
  }
)

export const checklistInstanceRepository = new Proxy(
  {} as ChecklistInstanceRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getChecklistInstanceRepository() as any)[prop]
    },
  }
)

export const checklistInstanceItemRepository = new Proxy(
  {} as ChecklistInstanceItemRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getChecklistInstanceItemRepository() as any)[prop]
    },
  }
)

export const assetHandoverRepository = new Proxy(
  {} as AssetHandoverRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getAssetHandoverRepository() as any)[prop]
    },
  }
)

export const finalSettlementRepository = new Proxy(
  {} as FinalSettlementRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getFinalSettlementRepository() as any)[prop]
    },
  }
)

export const finalSettlementLineRepository = new Proxy(
  {} as FinalSettlementLineRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getFinalSettlementLineRepository() as any)[prop]
    },
  }
)

export const checklistTemplateService = new Proxy(
  {} as ChecklistTemplateService,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getChecklistTemplateService() as any)[prop]
    },
  }
)

export const checklistInstanceService = new Proxy(
  {} as ChecklistInstanceService,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getChecklistInstanceService() as any)[prop]
    },
  }
)

export const finalSettlementService = new Proxy(
  {} as FinalSettlementService,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getFinalSettlementService() as any)[prop]
    },
  }
)
