import type {
  AccountMappingKey,
  JournalEntryDto,
  ModuleState,
  PermissionKey,
  PostBusinessEventInput,
  ProductModuleKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type { ExpenseErrorCode } from "@avuny/contracts/expenses"
import type { Result } from "@avuny/utils"
import type { Tx } from "@avuny/db"
import type { createExpensesRepository } from "./expenses.repository.js"
import type { createExpensesService } from "./expenses.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type ExpensesRepository = ReturnType<typeof createExpensesRepository>
export type ExpensesService = ReturnType<typeof createExpensesService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Service-level module gate (attendance precedent). The service reads
 * the entitlement snapshot's module states and rejects writes when
 * `hr_expenses` is not "enabled". Permission is checked BEFORE the gate
 * (D-EMP-5 pattern — see the service header; SPEC §7 says gate first,
 * the deviation is flagged for Bot-001 in the PR body).
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Scope resolution (D-EMP-8, shared with employee, attendance and
 * leave). The service applies the scope; the route only checks the
 * permission. Scope levels:
 * - "all": the actor sees every expense record in the organization.
 * - "direct-reports": the actor sees their own records plus the
 *   records of the employees whose `manager_id` is the actor's row.
 * - "own": the actor sees only their own records (linked via the
 *   employee row's `user_id`).
 *
 * `read_all:hr-expense-claim` / `read_all:hr-advance` /
 * `read_all:hr-loan` bypass the resolver for their resource: an actor
 * holding the key always resolves to "all" for that resource,
 * whatever the resolver says. Production wiring (deps.ts) supplies the
 * shared HR scope resolver (hr-security, D-SEC-6/7, #464) over the
 * actor's `hr_scope` grants: owner/Administrator and `scope_all` resolve to "all",
 * `scope_direct_reports` to "direct-reports", and `scope_own` — or no
 * scope grant at all — to "own". The
 * service only depends on this port, so the resolver can be swapped
 * without touching the service. `employeeId` is the actor's own
 * employee row id in this organization, or null when the actor has
 * no linked employee row.
 */
export type ExpensesScope = "all" | "direct-reports" | "own"

export interface ScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{ scope: ExpensesScope; employeeId: string | null }>
}

/**
 * Accounting port (vendor-bill precedent): the accounting service
 * behind it. Expenses only posts — it never reads accounting tables
 * and never reverses a journal (A1). The `Result` error is `any`
 * because the accounting service's error is `AccountingErrorCode`;
 * the service translates the codes it understands and surfaces the
 * rest unchanged (see `postEvent` in expenses.service.ts).
 */
export interface AccountingPort {
  postBusinessEvent(
    actorId: string | null,
    orgId: string,
    event: PostBusinessEventInput,
    tx?: Tx
  ): Promise<Result<JournalEntryDto, any>>
}

export type { AccountMappingKey }

/**
 * Every code an expenses service method can return: the 36 contracts
 * codes, the shared permission denial, and the two accounting codes
 * the service surfaces unchanged through HR routes —
 * `JOURNAL_NOT_POSTED_MODULE_OFF` (accounting off, 403) and
 * `JOURNAL_ENTRY_PERIOD_CLOSED` (entry date in a closed period, 409).
 * `JOURNAL_NOT_POSTED_MODULE_OFF` exists in no contracts errors
 * object yet — it is the shared accounting module-off code, pending
 * the accounting owner adding it to `AccountingErrorCode`; HR never
 * invents its own accounting-off code. The route error maps list
 * exactly these codes.
 */
export type ExpenseServiceCode =
  | ExpenseErrorCode
  | RoleErrorCode
  | "JOURNAL_NOT_POSTED_MODULE_OFF"
  | "JOURNAL_ENTRY_PERIOD_CLOSED"

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_expenses`, how many records are involved, and a link
 * to fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_EXPENSE_HAS_DRAFT_CLAIMS". */
  code: string
  /** Human-readable description of the blocker. */
  what: string
  /** How many records are involved. */
  howMany: number
  /** Link to fix it (list filtered to the blocking records, or settings). */
  link: string
}

export interface CanDisableResult {
  allowed: boolean
  blockers: CanDisableBlocker[]
}

export interface ExpensesServiceDeps {
  repository: ExpensesRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  accounting: AccountingPort
  /**
   * Scope resolution (D-EMP-8). Required (#464): every construction
   * supplies a resolver, so an omitted resolver can never widen
   * an actor to "all".
   */
  scope: ScopeResolver
}
