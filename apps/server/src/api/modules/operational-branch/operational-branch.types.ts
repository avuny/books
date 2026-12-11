import type {
  ActivityLogAction,
  CreateOperationalBranchInput,
  DeleteOperationalBranchResult,
  OperationalBranchBlockersDto,
  OperationalBranchDto,
  OperationalBranchListQuery,
  OperationalBranchListResponse,
  OperationalBranchOptionDto,
  OperationalBranchOptionsQuery,
  OperationalBranchStatus,
  OperationalBranchType,
  OptionListResponse,
  PermissionKey,
  RoleErrorCode,
  UpdateOperationalBranchInput,
  OperationalBranchErrorCode,
} from "@avuny/contracts"
import type { OperationalBranch, Tx } from "@avuny/db"
import type { Result } from "@avuny/utils"
import type { permissionChecker } from "../role/index.js"
import type { createOperationalBranchRepository } from "./operational-branch.repository.js"
import type { createOperationalBranchService } from "./operational-branch.service.js"
import type { OperationalBranchBlockerRegistry } from "./operational-branch.blockers.js"
import type { OperationalBranchUsageRegistry } from "./operational-branch.usage.js"

export type OperationalBranchRepository = ReturnType<typeof createOperationalBranchRepository>
export type OperationalBranchService = ReturnType<typeof createOperationalBranchService>

export type PermissionChecker = Pick<typeof permissionChecker, "check">

/** Audit sink. `deps.ts` adapts the real activity-log service to this one method. */
export interface AuditEntry {
  orgId: string
  actorId: string
  /** `<module>.<event>`, taken from OPERATIONAL_BRANCH_AUDIT_EVENTS. */
  action: ActivityLogAction
  resourceId: string
  metadata?: Record<string, unknown>
}
export interface ActivityLog {
  record(entry: AuditEntry): Promise<void>
}

export interface OperationalBranchServiceDeps {
  repository: OperationalBranchRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  usage: OperationalBranchUsageRegistry
  blockers: OperationalBranchBlockerRegistry
}

export type Code = OperationalBranchErrorCode | RoleErrorCode

/** Outcome of a repository write that can hit a named unique index. */
export type WriteResult<T> =
  | { ok: true; row: T }
  | { ok: false; reason: "code_taken" | "default_taken" }

export type { Tx, OperationalBranch }
export type {
  CreateOperationalBranchInput,
  DeleteOperationalBranchResult,
  OperationalBranchBlockersDto,
  OperationalBranchDto,
  OperationalBranchListQuery,
  OperationalBranchListResponse,
  OperationalBranchOptionDto,
  OperationalBranchOptionsQuery,
  OperationalBranchStatus,
  OperationalBranchType,
  OptionListResponse,
  Result,
  UpdateOperationalBranchInput,
}

export interface OperationalBranchListFilters {
  status?: OperationalBranchStatus
  search?: string
  page: number
  pageSize: number
}

export interface OperationalBranchOptionFilters {
  search?: string
  limit: number
}

export type OperationalBranchPatch = Partial<
  Pick<
    OperationalBranch,
    | "code"
    | "nameEn"
    | "nameAr"
    | "type"
    | "status"
    | "isDefault"
    | "addressLine"
    | "city"
    | "region"
    | "postalCode"
    | "countryCode"
    | "contactName"
    | "contactPhone"
    | "contactEmail"
  >
>
