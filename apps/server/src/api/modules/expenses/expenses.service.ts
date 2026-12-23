import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  EXPENSE_ADVANCE_AUDIT_EVENTS,
  EXPENSE_CATEGORY_AUDIT_EVENTS,
  EXPENSE_CLAIM_AUDIT_EVENTS,
  EXPENSE_LOAN_AUDIT_EVENTS,
  ExpenseErrorCode,
  type CancelExpenseAdvanceInput,
  type CancelExpenseClaimInput,
  type CancelExpenseLoanInput,
  type CreateExpenseAdvanceInput,
  type CreateExpenseCategoryInput,
  type CreateExpenseClaimInput,
  type CreateExpenseLoanInput,
  type DecideExpenseAdvanceInput,
  type DecideExpenseAdvanceResponse,
  type DecideExpenseClaimInput,
  type DecideExpenseClaimResponse,
  type DecideExpenseLoanInput,
  type DecideExpenseLoanResponse,
  type DeleteExpenseCategoryResponse,
  type DisburseExpenseLoanInput,
  type ExpenseAdvanceDto,
  type ExpenseAdvanceOffsetListQuery,
  type ExpenseAdvanceOffsetListResponse,
  type ExpenseCategoryDto,
  type ExpenseCategoryOffsetListQuery,
  type ExpenseCategoryOffsetListResponse,
  type ExpenseCategoryOptionsQuery,
  type ExpenseLoanOptionsQuery,
  type ExpenseAdvanceOptionsQuery,
  type ExpenseClaimDto,
  type ExpenseClaimOffsetListQuery,
  type ExpenseClaimOffsetListResponse,
  type ExpenseEmployeeBalanceDto,
  type ExpenseEmployeeBalanceQuery,
  type ExpenseLoanDto,
  type ExpenseLoanInstallmentOffsetListQuery,
  type ExpenseLoanInstallmentOffsetListResponse,
  type ExpenseLoanOffsetListQuery,
  type ExpenseLoanOffsetListResponse,
  type GiveExpenseAdvanceInput,
  type RecoverExpenseAdvanceInput,
  type RepostExpenseClaimPostingInput,
  type RepostExpenseLoanPostingInput,
  type RepostExpenseAdvancePostingInput,
  type ReimburseExpenseClaimInput,
  type SettleExpenseAdvanceInput,
  type UpdateExpenseAdvanceInput,
  type UpdateExpenseCategoryInput,
  type UpdateExpenseClaimInput,
  type UpdateExpenseLoanInput,
  ExpenseCategoryOptionCursorSchema,
  ExpenseLoanOptionCursorSchema,
  ExpenseAdvanceOptionCursorSchema,
} from "@avuny/contracts/expenses"
import {
  type AccountMappingKey,
  type OptionListResponse,
  RoleErrorCode,
  SELF_SERVICE_PERMISSIONS,
  type ActivityLogAction,
  type PermissionKey,
  type PostBusinessEventInput,
  type ProductModuleKey,
} from "@avuny/contracts"
import { v5 as uuidv5 } from "uuid"

import type {
  HrAdvance,
  HrExpenseClaim,
  HrExpenseClaimLine,
  HrExpenseCategory,
  HrLoan,
  HrLoanInstallment,
  Tx,
} from "@avuny/db"
import {
  toExpenseAdvanceDto,
  toExpenseCategoryDto,
  toExpenseClaimDto,
  toExpenseEmployeeBalanceDto,
  toExpenseLoanDto,
  toExpenseLoanInstallmentDto,
} from "./expenses.mapper.js"
import { EXPENSES_PERMISSIONS as P } from "./expenses.permissions.js"
import {
  advanceBalanceMinor,
  buildInstallmentSchedule,
  exceedsApprovalThreshold,
  minorToNumber,
  sumAmountsMinor,
  todayInTimezone,
} from "./expenses.rules.js"
import type {
  ExpenseAdvancePatch,
  ExpenseCategoryPatch,
  ExpenseClaimPatch,
  ExpenseLoanInstallmentPatch,
  ExpenseLoanPatch,
} from "./expenses.repository.js"
import type {
  CanDisableBlocker,
  CanDisableResult,
  ExpenseServiceCode,
  ExpensesScope,
  ExpensesServiceDeps,
} from "./expenses.types.js"

type Code = ExpenseServiceCode

/** Sentinel employee id used when a scoped actor has no linked row: matches nothing. */
const ZERO_EMPLOYEE_ID = "00000000-0000-0000-0000-000000000000"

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

/** Scope denial: the actor may not act on this employee's data. */
const scopeForbidden = (code: ExpenseErrorCode): Failure => ({
  ok: false as const,
  error: code,
  msg: "You do not have permission to perform this expense action",
})

const moduleDisabled = (code: ExpenseErrorCode): Failure => ({
  ok: false as const,
  error: code,
  msg: "Expenses are disabled for this organization",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Thrown inside a transaction callback to force rollback (#963).
 * Returning a failure value from a Drizzle transaction callback
 * commits whatever was already written, so a posting failure after
 * the status write must throw instead: status and journal commit
 * together or not at all. Caught by `transact` below and returned
 * as the ordinary failure.
 */
class TransactionRollback extends Error {
  constructor(readonly failure: Failure) {
    super(failure.msg)
  }
}

function rollback(failure: Failure): never {
  throw new TransactionRollback(failure)
}

/**
 * Product modules that depend on `hr_expenses`: none yet — nothing
 * hard-depends on expenses in v1 (payroll soft-depends on it for
 * reimbursement and recovery, which does not block disabling). The
 * loop in `canDisable` stays so a future dependent is one entry.
 */
const HR_DEPENDENT_MODULES: readonly ProductModuleKey[] = []

/**
 * Expenses service (HR 07, #470).
 *
 * Permission vs gate (D-EMP-5 pattern, repeated here — see the report):
 * the permission check runs FIRST, then the module gate, and only on
 * writes. Reads are not gated, so data stays readable while
 * `hr_expenses` is disabled (H11). SPEC §7 says gate before
 * permission; the employee precedent (D-EMP-5) is permission first,
 * and this service follows the precedent so the HR services behave
 * the same. The deviation is flagged for Bot-001 in the PR body. The
 * gate key is `hr_expenses` (not `hr_core`): each resource reports
 * its own `*_MODULE_DISABLED` code.
 *
 * Scope (D-EMP-8) — applied HERE, in the service; routes only check
 * the permission. `read_all:hr-expense-claim` / `read_all:hr-advance`
 * / `read_all:hr-loan` bypass the resolver for their resource (an HR
 * role sees all); otherwise the resolver decides
 * "all" | "direct-reports" | "own". Single-row reads fetch the row
 * first and answer 404 when it is outside the actor's scope — existence
 * is not leaked across scopes; single-row writes answer
 * `*_FORBIDDEN`. Expense categories are structural, not personal:
 * scope narrows nothing on their CRUD (org-structure precedent).
 *
 * Money is INTEGER MINOR UNITS everywhere (contracts, H2): amounts
 * are digit strings on the wire and bigint (number mode) in the DB;
 * totals and balances are service-derived, never stored — claim total
 * = the sum of its lines, advance balance = amount minus settled,
 * loan outstanding = principal minus PAID installments (R1).
 *
 * R2 — approval is by any actor holding `approve:*` except the
 * requester (H12: `requestedBy === actorId` is refused). There is NO
 * manager chain in v1: the expenses tables carry no approver chain
 * (leave R4 does not apply here; SPEC R2 only forbids self-approval).
 * A category's `approvalThresholdMinor` is data, never a gate: the
 * service records whether a line exceeds its category's threshold in
 * the approval audit metadata (`thresholdExceeded`) but does not
 * refuse the decision — the extra-approval chain is rules-engine
 * #468 work (D-EXP-6).
 *
 * R3 — installments are created at approval: equal amounts, half-up
 * rounding on the final minor unit, the last taking the remainder
 * (`buildInstallmentSchedule` in expenses.rules.ts), due monthly from
 * `firstDueDate`. They stay PENDING until payroll marks them PAID
 * (`markLoanInstallmentPaid`); the loan flips to REPAID when the
 * last one is paid. No interest in v1 (D-HR-14).
 *
 * R5 — every posting goes through the accounting module via
 * `AccountingPort.postBusinessEvent`, in the same transaction as the
 * status change. Nothing commits until the posting is durable
 * (#963): a posting failure throws `TransactionRollback` inside the
 * transaction callback, so the status change rolls back with any
 * partial journals — status and journal never diverge. So approving
 * with Accounting off surfaces JOURNAL_NOT_POSTED_MODULE_OFF (403)
 * and leaves the claim SUBMITTED; an unmapped key surfaces
 * HR_ACCOUNT_MAPPING_MISSING (409) naming the key. Rows diverged by
 * the old status-first order are repaired by the repost endpoints,
 * which re-run the same deterministic posting events (a duplicate
 * source is success). A
 * duplicate source (idempotent repost) is success: the journal is
 * already there. A closed period surfaces JOURNAL_ENTRY_PERIOD_CLOSED
 * (409) unchanged. HR never posts its own journals and never reads
 * accounting tables (A1).
 *
 * A claim's lines may span several categories, but
 * `expense_claim_approved` carries ONE mapping key — so an approval
 * posts ONE event per distinct mapping key (the per-key subtotal),
 * with a deterministic UUIDv5 source id derived from
 * `${claimId}:${key}` so each category-group journal is idempotent
 * on its own key (D-EXP-7: composite *strings* were rejected by
 * accounting's uuid sourceId column, so the composite lives inside
 * the v5 name; a single-category claim posts exactly one event and
 * the claim id is in `sourceRef`). A settle posts one event per
 * settlement; its source id is the UUIDv5 of
 * `${advanceId}:${settledTotalAfter}` (the settled total strictly
 * increases, so each settlement posts a distinct journal).
 *
 * Cancel has no CANCELLED status in the contracts: cancelling a
 * DRAFT or SUBMITTED claim / advance / loan soft-deletes it (the row
 * stays, `deleted_at` set, lines soft-deleted with the claim) and
 * logs `<resource>.updated` with `{status: "CANCELLED"}`. A decided
 * document cannot be cancelled — REJECTED is the approver's terminal
 * state. D-EXP-1 (no delete action) stands.
 *
 * Reimbursement: PAYROLL is refused with
 * HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED (409) until payroll
 * (#469) merges (AC4 unprovable until then); CASH / BANK posts
 * `expense_reimbursement` and moves the claim to REIMBURSED.
 *
 * Recovery: `recoverExpenseAdvance` posts `employee_advance_recovered`
 * for the FULL remaining balance and moves the advance to RECOVERED
 * (D-EXP-3: the accounting owner is asked to confirm the standalone
 * event; recovery through payroll stays inside the payroll journal).
 * `markAdvanceRecovered` and `markLoanInstallmentPaid` are the
 * unrouted payroll seams (#469 calls them in its own transaction):
 * they post nothing — the payroll journal covers the money.
 *
 * No tax logic, no statutory figures as active data (H2/H2a/H9,
 * D-HR-8: statutory categories stay DRAFT), no quota calls. Every
 * state change logs its event (H13); no sensitive values in metadata
 * (H7) — DTOs carry employee ids only. The claim currency is not
 * validated against the org currency (no error code exists for a
 * mismatch — D-EXP-8, open with Bot-002 / the currency module).
 * `asOfDate` on the balance is the date the balance is reported for;
 * v1 computes the current position (no historical replay).
 */
/**
 * Accounting's journal `sourceId` is a UUID column, so the composite
 * source ids the expenses design needs are derived as deterministic
 * UUIDv5 values (URL namespace): the same composite always maps to the
 * same UUID, so an idempotent repost is still recognised, and a
 * different mapping key or settlement total maps to a different UUID,
 * so each per-key / per-settlement journal posts on its own. The
 * document id itself stays in `sourceRef` for traceability.
 * (D-EXP-7: composite *strings* were rejected by accounting's uuid
 * column — CI proved it with `invalid input syntax for type uuid` —
 * so the composite lives inside the v5 name, not in the column.)
 */
export function expenseJournalSourceId(composite: string): string {
  return uuidv5(composite, uuidv5.URL)
}

export function createExpensesService(deps: ExpensesServiceDeps) {
  const repo = deps.repository

  /**
   * Run a transaction whose callback may `rollback(failure)` after
   * writes have started (#963): the throw rolls the transaction
   * back, and the failure is returned as an ordinary outcome.
   */
  const transact = async <T>(
    fn: (tx: Tx) => Promise<Outcome<T>>
  ): Promise<Outcome<T>> => {
    try {
      return await repo.transaction(fn)
    } catch (err) {
      if (err instanceof TransactionRollback) return err.failure
      throw err
    }
  }

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Claim submit / cancel run under create OR update (#1425, leave
   * precedent): a self-service member holding only
   * `create:hr-expense-claim` creates a DRAFT and must be able to
   * send it for a decision (or withdraw it). Visibility scope is
   * still enforced on the row. Editing stays update-only.
   */
  const canSubmitOrCancelClaim = async (actorId: string, orgId: string) =>
    (await can(actorId, P.CLAIM_UPDATE, orgId)) ||
    (await can(actorId, P.CLAIM_CREATE, orgId))

  /**
   * #1837: the same own-row equality as #1401, for the rest of the
   * lifecycle (submit / cancel / clock-out). `request_change:hr-self`
   * satisfies those checks only when the target row's employeeId is
   * the actor's own linked employee row. Scope is never consulted,
   * so `request_change` plus `scope_all` still cannot act on
   * another employee's row, and a suppressed/unlinked row
   * (`employeeId: null`) never matches. No grant is widened.
   */
  const canActOnOwnRow = async (
    actorId: string,
    orgId: string,
    employeeId: string
  ): Promise<boolean> => {
    if (!(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId)))
      return false
    const { employeeId: linkedId } = await deps.scope.resolve(actorId, orgId)
    return linkedId !== null && linkedId === employeeId
  }

  /**
   * #1401 option B: `request_change:hr-self` satisfies the create
   * check only when the target is the actor's own linked employee
   * row. The equality is load-bearing — scope is never consulted
   * here, so `request_change` plus `scope_all` still cannot create
   * on another employee's row. The linked row comes from the scope
   * resolver directly (not the effective scope, which nulls it
   * under `read_all:*`), and the resolver looks it up for "all"
   * actors too, so an admin also holding Employee is not refused
   * on their own row. No `create:*` grant is widened.
   */
  const canCreateForEmployee = async (
    actorId: string,
    orgId: string,
    employeeId: string,
    createKey: PermissionKey
  ): Promise<boolean> => {
    if (await can(actorId, createKey, orgId)) return true
    return canActOnOwnRow(actorId, orgId, employeeId)
  }

  /**
   * Service-level module gate (attendance precedent). Permission is
   * checked BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string,
    code: ExpenseErrorCode
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_expenses"] !== "enabled") return moduleDisabled(code)
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /** D-EMP-8 — resolve the actor's scope via the required resolver (#464). */
  const resolveScope = async (
    actorId: string,
    orgId: string
  ): Promise<{ scope: ExpensesScope; employeeId: string | null }> => {
    return deps.scope.resolve(actorId, orgId)
  }

  /**
   * `read_all:*` bypasses the resolver for its resource: an actor
   * holding the key always resolves to "all" for that resource.
   */
  const resolveEffectiveScope = async (
    actorId: string,
    orgId: string,
    readAll: PermissionKey
  ): Promise<{ scope: ExpensesScope; employeeId: string | null }> => {
    if (await can(actorId, readAll, orgId)) {
      return { scope: "all", employeeId: null }
    }
    return resolveScope(actorId, orgId)
  }

  /** D-EMP-8 — repository filter for a resolved scope ("all" → none). */
  const scopeEmployeeIds = async (
    orgId: string,
    resolved: { scope: ExpensesScope; employeeId: string | null }
  ): Promise<string[] | undefined> => {
    if (resolved.scope === "all") return undefined
    // A scoped actor with no linked employee row sees nothing: the
    // zero UUID matches no row (never fall through to "all").
    if (!resolved.employeeId) return [ZERO_EMPLOYEE_ID]
    if (resolved.scope === "own") return [resolved.employeeId]
    const reports = await repo.findDirectReportIds(orgId, resolved.employeeId)
    return [resolved.employeeId, ...reports]
  }

  /** D-EMP-8 — single-employee visibility: out-of-scope rows are hidden. */
  const isEmployeeVisible = async (
    orgId: string,
    employeeId: string,
    resolved: { scope: ExpensesScope; employeeId: string | null }
  ): Promise<boolean> => {
    if (resolved.scope === "all") return true
    if (!resolved.employeeId) return false
    if (employeeId === resolved.employeeId) return true
    if (resolved.scope !== "direct-reports") return false
    const employee = await repo.findEmployeeById(orgId, employeeId)
    if (!employee) return false
    return employee.managerId === resolved.employeeId
  }

  const isClaimVisible = (
    orgId: string,
    claim: HrExpenseClaim,
    resolved: { scope: ExpensesScope; employeeId: string | null }
  ): Promise<boolean> => isEmployeeVisible(orgId, claim.employeeId, resolved)

  const isAdvanceVisible = (
    orgId: string,
    advance: HrAdvance,
    resolved: { scope: ExpensesScope; employeeId: string | null }
  ): Promise<boolean> => isEmployeeVisible(orgId, advance.employeeId, resolved)

  const isLoanVisible = (
    orgId: string,
    loan: HrLoan,
    resolved: { scope: ExpensesScope; employeeId: string | null }
  ): Promise<boolean> => isEmployeeVisible(orgId, loan.employeeId, resolved)

  /** Today in the org time zone (H3/A6): the posting date for every journal event. */
  const postingDate = async (orgId: string, tx?: Tx): Promise<string> => {
    const settings = await repo.getOrgSettings(orgId, tx)
    return todayInTimezone(settings?.timezone ?? null)
  }

  /**
   * Post one business event to accounting (R5). Callers throw
   * `TransactionRollback` on a failure here so the status change
   * written earlier in the transaction rolls back with it (#963).
   * Accounting off is checked HERE in
   * the HR service — `postBusinessEvent` itself has no gate check.
   * `JOURNAL_ENTRY_DUPLICATE_SOURCE` is success (idempotent repost:
   * the journal is already there). `ACCOUNT_MAPPING_MISSING` is
   * translated to the HR-wide `HR_ACCOUNT_MAPPING_MISSING` with
   * accounting's message, which names the missing key. Anything else
   * surfaces with accounting's own code (the route error map falls
   * back to 500 for unlisted codes — those are accounting bugs, not
   * HR states).
   */
  const postEvent = async (
    orgId: string,
    actorId: string,
    event: PostBusinessEventInput,
    tx?: Tx
  ): Promise<Outcome<{ journalEntryId: string | null }>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["accounting"] !== "enabled") {
      return stop(
        "JOURNAL_NOT_POSTED_MODULE_OFF",
        "Accounting is disabled for this organization, so the journal entry was not posted"
      )
    }
    const posted = await deps.accounting.postBusinessEvent(
      actorId,
      orgId,
      event,
      tx
    )
    if (posted.success) {
      return { ok: true, value: { journalEntryId: posted.data.id } }
    }
    if (posted.error === "ACCOUNT_MAPPING_MISSING") {
      return stop(
        ExpenseErrorCode.HR_ACCOUNT_MAPPING_MISSING,
        posted.msg ?? "No account is mapped to a required posting role"
      )
    }
    if (posted.error === "JOURNAL_ENTRY_DUPLICATE_SOURCE") {
      return { ok: true, value: { journalEntryId: null } }
    }
    if (posted.error === "JOURNAL_ENTRY_PERIOD_CLOSED") {
      return stop(
        "JOURNAL_ENTRY_PERIOD_CLOSED",
        posted.msg ?? "The entry date falls in a closed accounting period"
      )
    }
    return stop(
      posted.error as Code,
      posted.msg ?? "The journal entry could not be posted"
    )
  }

  /** The claim DTO with its lines (one read after the write). */
  const claimDto = async (
    orgId: string,
    claim: HrExpenseClaim
  ): Promise<ExpenseClaimDto> => {
    const lines = await repo.listExpenseClaimLines(orgId, claim.id)
    return toExpenseClaimDto(claim, lines)
  }

  /** The loan DTO with its schedule (one read after the write). */
  const loanDto = async (orgId: string, loan: HrLoan) => {
    const installments = await repo.listAllLoanInstallments(orgId, loan.id)
    return toExpenseLoanDto(loan, installments)
  }

  /* ---------------------------------------------------------- expense category */

  async function createExpenseCategory(
    actorId: string,
    orgId: string,
    input: CreateExpenseCategoryInput
  ): Promise<Result<ExpenseCategoryDto, Code>> {
    if (!(await can(actorId, P.CATEGORY_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CATEGORY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const existing = await repo.findExpenseCategoryByCode(orgId, input.code)
    if (existing) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_EXPENSE_CATEGORY_CODE_CONFLICT,
          "A category with this code already exists in this organization"
        )
      )
    }

    const row = await repo.insertExpenseCategory(orgId, {
      code: input.code,
      // New categories start DRAFT (D-HR-8): the DB defaults the
      // status to DRAFT; the service states it explicitly.
      status: "DRAFT",
      nameEn: input.nameEn,
      nameAr: input.nameAr,
      descriptionEn: input.descriptionEn ?? null,
      descriptionAr: input.descriptionAr ?? null,
      expenseMappingKey: input.expenseMappingKey ?? null,
      requiresReceipt: input.requiresReceipt ?? false,
      approvalThresholdMinor:
        input.approvalThresholdMinor !== undefined &&
        input.approvalThresholdMinor !== null
          ? minorToNumber(input.approvalThresholdMinor)
          : null,
    })
    const dto = toExpenseCategoryDto(row)
    await audit(orgId, actorId, EXPENSE_CATEGORY_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    return ok({ data: dto, msg: "Expense category created" })
  }

  async function getExpenseCategory(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ExpenseCategoryDto, Code>> {
    if (!(await can(actorId, P.CATEGORY_READ, orgId)))
      return toFailure(forbidden())
    const row = await repo.findExpenseCategoryById(orgId, id)
    if (!row) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND,
          "Expense category not found"
        )
      )
    }
    return ok({
      data: toExpenseCategoryDto(row),
      msg: "Expense category retrieved",
    })
  }

  async function listExpenseCategories(
    actorId: string,
    orgId: string,
    query: ExpenseCategoryOffsetListQuery
  ): Promise<Result<ExpenseCategoryOffsetListResponse, Code>> {
    if (!(await can(actorId, P.CATEGORY_LIST, orgId)))
      return toFailure(forbidden())
    const { rows, total } = await repo.listExpenseCategories(orgId, {
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toExpenseCategoryDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Expense categories retrieved",
    })
  }

  async function listExpenseCategoryOptions(
    actorId: string,
    orgId: string,
    query: ExpenseCategoryOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.CATEGORY_LIST, orgId)))
      return toFailure(forbidden())
    // Pickers list usable categories: ACTIVE unless the caller asks
    // for a status explicitly.
    const rows = await repo.listExpenseCategoryOptions(orgId, {
      search: query.search || undefined,
      after: decodeCursor(query.cursor, ExpenseCategoryOptionCursorSchema),
      status: query.status ?? "ACTIVE",
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      name: row.name,
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map(({ id, name }) => ({ id, name })),
        nextCursor: page.nextCursor,
      },
      msg: "Expense category options retrieved",
    })
  }

  async function listExpenseLoanOptions(
    actorId: string,
    orgId: string,
    query: ExpenseLoanOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.LOAN_LIST, orgId)))
      return toFailure(forbidden())
    const rows = await repo.listExpenseLoanOptions(orgId, {
      search: query.search || undefined,
      after: decodeCursor(query.cursor, ExpenseLoanOptionCursorSchema),
      status: query.status,
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map(({ id, name }) => ({ id, name })),
        nextCursor: page.nextCursor,
      },
      msg: "Expense loan options retrieved",
    })
  }

  async function listExpenseAdvanceOptions(
    actorId: string,
    orgId: string,
    query: ExpenseAdvanceOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.ADVANCE_LIST, orgId)))
      return toFailure(forbidden())
    const rows = await repo.listExpenseAdvanceOptions(orgId, {
      search: query.search || undefined,
      after: decodeCursor(query.cursor, ExpenseAdvanceOptionCursorSchema),
      status: query.status,
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map(({ id, name }) => ({ id, name })),
        nextCursor: page.nextCursor,
      },
      msg: "Expense advance options retrieved",
    })
  }

  async function updateExpenseCategory(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateExpenseCategoryInput
  ): Promise<Result<ExpenseCategoryDto, Code>> {
    if (!(await can(actorId, P.CATEGORY_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CATEGORY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrExpenseCategory>> => {
        const current = await repo.findExpenseCategoryById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND,
            "Expense category not found"
          )
        }
        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findExpenseCategoryByCode(
            orgId,
            input.code,
            tx
          )
          if (clash) {
            return stop(
              ExpenseErrorCode.HR_EXPENSE_CATEGORY_CODE_CONFLICT,
              "A category with this code already exists in this organization"
            )
          }
        }
        const patch: ExpenseCategoryPatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (input.nameEn !== undefined) patch.nameEn = input.nameEn
        if (input.nameAr !== undefined) patch.nameAr = input.nameAr
        if (input.descriptionEn !== undefined)
          patch.descriptionEn = input.descriptionEn
        if (input.descriptionAr !== undefined)
          patch.descriptionAr = input.descriptionAr
        if (input.expenseMappingKey !== undefined)
          patch.expenseMappingKey = input.expenseMappingKey
        if (input.requiresReceipt !== undefined)
          patch.requiresReceipt = input.requiresReceipt
        if (input.approvalThresholdMinor !== undefined)
          patch.approvalThresholdMinor =
            input.approvalThresholdMinor === null
              ? null
              : minorToNumber(input.approvalThresholdMinor)
        if (input.status !== undefined) patch.status = input.status
        const updated = await repo.updateExpenseCategory(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND,
            "Expense category not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseCategoryDto(outcome.value)
    await audit(orgId, actorId, EXPENSE_CATEGORY_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateExpenseCategoryInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Expense category updated" })
  }

  async function deleteExpenseCategory(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteExpenseCategoryResponse, Code>> {
    if (!(await can(actorId, P.CATEGORY_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CATEGORY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string }>> => {
        const current = await repo.findExpenseCategoryById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND,
            "Expense category not found"
          )
        }
        const inUse = await repo.countClaimLinesForCategory(orgId, id, tx)
        if (inUse > 0) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CATEGORY_REFERENCED,
            "This category is still in use and cannot be deleted"
          )
        }
        const deleted = await repo.softDeleteExpenseCategory(orgId, id, tx)
        if (!deleted) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND,
            "Expense category not found"
          )
        }
        return { ok: true, value: { id } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, EXPENSE_CATEGORY_AUDIT_EVENTS.DELETED, id, {})
    return ok({ data: { id }, msg: "Expense category deleted" })
  }

  /* ---------------------------------------------------------- expense claim */

  /** Validate claim lines (defense: the schema already enforces these). */
  const validateClaimLines = async (
    orgId: string,
    lines: ReadonlyArray<{
      categoryId: string
      amountMinor: string
    }>,
    tx?: Tx
  ): Promise<Failure | null> => {
    if (lines.length === 0) {
      return stop(
        ExpenseErrorCode.HR_EXPENSE_CLAIM_NO_LINES,
        "An expense claim needs at least one line"
      )
    }
    for (const line of lines) {
      if (BigInt(line.amountMinor) <= 0n) {
        return stop(
          ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_AMOUNT,
          "The expense amount must be greater than zero"
        )
      }
      const category = await repo.findExpenseCategoryById(
        orgId,
        line.categoryId,
        tx
      )
      if (!category) {
        return stop(
          ExpenseErrorCode.HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND,
          "Expense category not found"
        )
      }
    }
    return null
  }

  async function createExpenseClaim(
    actorId: string,
    orgId: string,
    input: CreateExpenseClaimInput
  ): Promise<Result<ExpenseClaimDto, Code>> {
    if (
      !(await canCreateForEmployee(
        actorId,
        orgId,
        input.employeeId,
        P.CLAIM_CREATE
      ))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    if (!(await isEmployeeVisible(orgId, input.employeeId, resolved))) {
      return toFailure(
        scopeForbidden(ExpenseErrorCode.HR_EXPENSE_CLAIM_FORBIDDEN)
      )
    }
    const invalid = await validateClaimLines(orgId, input.lines)
    if (invalid) return toFailure(invalid)

    // R1 — the total is the sum of the lines, computed here; the
    // client never sends a total.
    const totalMinor = sumAmountsMinor(input.lines.map((l) => l.amountMinor))
    const { claim, lines } = await repo.transaction(async (tx) => {
      const inserted = await repo.insertExpenseClaim(
        orgId,
        {
          employeeId: input.employeeId,
          currency: input.currency,
          totalAmountMinor: minorToNumber(totalMinor),
          status: "DRAFT",
          note: input.note ?? null,
          requestedBy: actorId,
          decidedBy: null,
          decisionNote: null,
          decidedAt: null,
          reimbursedAt: null,
          reimbursementMethod: null,
        },
        tx
      )
      const insertedLines = await repo.insertExpenseClaimLines(
        orgId,
        inserted.id,
        input.lines.map((line) => ({
          expenseCategoryId: line.categoryId,
          expenseDate: line.expenseDate,
          description: line.description,
          amountMinor: minorToNumber(line.amountMinor),
        })),
        tx
      )
      return { claim: inserted, lines: insertedLines }
    })
    const dto = toExpenseClaimDto(claim, lines)
    await audit(orgId, actorId, EXPENSE_CLAIM_AUDIT_EVENTS.CREATED, dto.id, {
      employeeId: dto.employeeId,
      totalAmountMinor: dto.totalAmountMinor,
      lineCount: dto.lines.length,
    })
    return ok({ data: dto, msg: "Expense claim created" })
  }

  async function getExpenseClaim(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ExpenseClaimDto, Code>> {
    if (!(await can(actorId, P.CLAIM_READ, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const row = await repo.findExpenseClaimById(orgId, id)
    if (!row || !(await isClaimVisible(orgId, row, resolved))) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
          "Expense claim not found"
        )
      )
    }
    return ok({
      data: await claimDto(orgId, row),
      msg: "Expense claim retrieved",
    })
  }

  async function listExpenseClaims(
    actorId: string,
    orgId: string,
    query: ExpenseClaimOffsetListQuery
  ): Promise<Result<ExpenseClaimOffsetListResponse, Code>> {
    if (!(await can(actorId, P.CLAIM_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const employeeIds = await scopeEmployeeIds(orgId, resolved)
    const { rows, total } = await repo.listExpenseClaims(orgId, {
      employeeId: query.employeeId,
      employeeIds,
      categoryId: query.categoryId,
      status: query.status,
      expenseDateFrom: query.expenseDateFrom,
      expenseDateTo: query.expenseDateTo,
      page: query.page,
      pageSize: query.pageSize,
    })
    const lines = await repo.listExpenseClaimLinesByClaimIds(
      orgId,
      rows.map((r) => r.id)
    )
    const byClaim = new Map<string, HrExpenseClaimLine[]>()
    for (const line of lines) {
      const arr = byClaim.get(line.claimId) ?? []
      arr.push(line)
      byClaim.set(line.claimId, arr)
    }
    return ok({
      data: {
        items: rows.map((row) =>
          toExpenseClaimDto(row, byClaim.get(row.id) ?? [])
        ),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Expense claims retrieved",
    })
  }

  async function updateExpenseClaim(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateExpenseClaimInput
  ): Promise<Result<ExpenseClaimDto, Code>> {
    if (!(await can(actorId, P.CLAIM_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrExpenseClaim>> => {
        const current = await repo.findExpenseClaimById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        if (!(await isClaimVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_EXPENSE_CLAIM_FORBIDDEN)
        }
        if (current.status !== "DRAFT") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE,
            "Only a draft expense claim can be changed"
          )
        }
        if (input.lines !== undefined) {
          const invalid = await validateClaimLines(orgId, input.lines, tx)
          if (invalid) return invalid
        }
        const patch: ExpenseClaimPatch = {}
        if (input.currency !== undefined) patch.currency = input.currency
        if (input.note !== undefined) patch.note = input.note
        if (input.lines !== undefined) {
          // A sent `lines` array REPLACES the stored set (house rule):
          // soft-delete the old lines, insert the new ones, recompute
          // the total from the new set.
          const totalMinor = sumAmountsMinor(
            input.lines.map((l) => l.amountMinor)
          )
          patch.totalAmountMinor = minorToNumber(totalMinor)
          await repo.softDeleteExpenseClaimLinesForClaim(orgId, id, tx)
          await repo.insertExpenseClaimLines(
            orgId,
            id,
            input.lines.map((line) => ({
              expenseCategoryId: line.categoryId,
              expenseDate: line.expenseDate,
              description: line.description,
              amountMinor: minorToNumber(line.amountMinor),
            })),
            tx
          )
        }
        const updated = await repo.updateExpenseClaim(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = await claimDto(orgId, outcome.value)
    await audit(orgId, actorId, EXPENSE_CLAIM_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateExpenseClaimInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Expense claim updated" })
  }

  async function submitExpenseClaim(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ExpenseClaimDto, Code>> {
    if (
      !(await canSubmitOrCancelClaim(actorId, orgId)) &&
      !(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrExpenseClaim>> => {
        const current = await repo.findExpenseClaimById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        if (!(await isClaimVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_EXPENSE_CLAIM_FORBIDDEN)
        }
        if (
          !(await canSubmitOrCancelClaim(actorId, orgId)) &&
          !(await canActOnOwnRow(actorId, orgId, current.employeeId))
        ) {
          return forbidden()
        }
        if (current.status !== "DRAFT") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE,
            "Only a draft expense claim can be submitted"
          )
        }
        const updated = await repo.updateExpenseClaim(
          orgId,
          id,
          { status: "SUBMITTED" },
          tx
        )
        if (!updated) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = await claimDto(orgId, outcome.value)
    await audit(orgId, actorId, EXPENSE_CLAIM_AUDIT_EVENTS.UPDATED, id, {
      status: "SUBMITTED",
    })
    return ok({ data: dto, msg: "Expense claim submitted" })
  }

  async function decideExpenseClaim(
    actorId: string,
    orgId: string,
    claimId: string,
    input: DecideExpenseClaimInput
  ): Promise<Result<DecideExpenseClaimResponse, Code>> {
    if (!(await can(actorId, P.CLAIM_APPROVE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{
          claim: HrExpenseClaim
          journalEntryIds: string[]
          thresholdExceeded: boolean
        }>
      > => {
        const current = await repo.findExpenseClaimById(orgId, claimId, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        if (current.status === "APPROVED" || current.status === "REJECTED") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_ALREADY_DECIDED,
            "This expense claim has already been decided"
          )
        }
        if (current.status !== "SUBMITTED") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE,
            "This expense claim is not waiting for a decision"
          )
        }
        // H12 — nobody approves their own claim.
        if (current.requestedBy === actorId) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_SELF_APPROVAL,
            "You cannot approve your own expense claim"
          )
        }
        const decidedAt = new Date()
        const decided = await repo.updateExpenseClaim(
          orgId,
          claimId,
          {
            status: input.decision,
            decidedBy: actorId,
            decidedAt,
            decisionNote: input.note ?? null,
          },
          tx
        )
        if (!decided) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        if (input.decision === "REJECTED") {
          // Rejecting posts nothing: no money moves.
          return {
            ok: true,
            value: {
              claim: decided,
              journalEntryIds: [],
              thresholdExceeded: false,
            },
          }
        }
        // APPROVED — post one `expense_claim_approved` event per
        // distinct mapping key (a claim's lines may span several
        // categories; the event carries one key). A posting failure
        // rolls the whole transaction back (#963), including the
        // status change above and any per-key journals already
        // posted in this transaction.
        const lines = await repo.listExpenseClaimLines(orgId, claimId, tx)
        const byKey = new Map<AccountMappingKey, string>()
        let thresholdExceeded = false
        for (const line of lines) {
          const category = await repo.findExpenseCategoryById(
            orgId,
            line.expenseCategoryId,
            tx
          )
          if (!category) {
            // After the status write: roll back, do not commit an
            // APPROVED claim with no journal (#963).
            rollback(
              stop(
                ExpenseErrorCode.HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND,
                "Expense category not found"
              )
            )
          }
          const key = (category.expenseMappingKey ??
            "GENERAL_EXPENSES") as AccountMappingKey
          byKey.set(
            key,
            sumAmountsMinor([byKey.get(key) ?? "0", String(line.amountMinor)])
          )
          // R2 — the threshold is data: record the exceedance, do
          // not refuse the decision (D-EXP-6).
          if (
            exceedsApprovalThreshold(
              String(line.amountMinor),
              category.approvalThresholdMinor === null
                ? null
                : String(category.approvalThresholdMinor)
            )
          ) {
            thresholdExceeded = true
          }
        }
        const date = await postingDate(orgId, tx)
        const journalEntryIds: string[] = []
        for (const [key, amountMinor] of byKey) {
          const posted = await postEvent(
            orgId,
            actorId,
            {
              event: "expense_claim_approved",
              sourceId: expenseJournalSourceId(`${claimId}:${key}`),
              sourceRef: claimId,
              date,
              amountMinor,
              expenseMappingKey: key,
            },
            tx
          )
          if (!posted.ok) rollback(posted)
          if (posted.value.journalEntryId) {
            journalEntryIds.push(posted.value.journalEntryId)
          }
        }
        return {
          ok: true,
          value: { claim: decided, journalEntryIds, thresholdExceeded },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { claim, journalEntryIds, thresholdExceeded } = outcome.value
    const dto = await claimDto(orgId, claim)
    if (input.decision === "APPROVED") {
      await audit(
        orgId,
        actorId,
        EXPENSE_CLAIM_AUDIT_EVENTS.APPROVED,
        claim.id,
        {
          employeeId: claim.employeeId,
          totalAmountMinor: dto.totalAmountMinor,
          journalEntryIds,
          thresholdExceeded,
        }
      )
      return ok({
        data: { claim: dto },
        msg: "Expense claim approved",
      })
    }
    // D-LVE-8 — a REJECTED decision logs `hr_expense_claim.updated`:
    // the registry has no `reject` action and no
    // `hr_expense_claim.rejected` event, so the update action's event
    // is the valid one.
    await audit(orgId, actorId, EXPENSE_CLAIM_AUDIT_EVENTS.UPDATED, claim.id, {
      decision: "REJECTED",
    })
    return ok({
      data: { claim: dto },
      msg: "Expense claim rejected",
    })
  }

  async function cancelExpenseClaim(
    actorId: string,
    orgId: string,
    id: string,
    input: CancelExpenseClaimInput
  ): Promise<Result<DecideExpenseClaimResponse, Code>> {
    if (
      !(await canSubmitOrCancelClaim(actorId, orgId)) &&
      !(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrExpenseClaim>> => {
        const current = await repo.findExpenseClaimById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        if (!(await isClaimVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_EXPENSE_CLAIM_FORBIDDEN)
        }
        if (
          !(await canSubmitOrCancelClaim(actorId, orgId)) &&
          !(await canActOnOwnRow(actorId, orgId, current.employeeId))
        ) {
          return forbidden()
        }
        if (current.status !== "DRAFT" && current.status !== "SUBMITTED") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE,
            "This expense claim can no longer be cancelled"
          )
        }
        // No CANCELLED status exists in the contracts: cancelling a
        // DRAFT / SUBMITTED claim soft-deletes it (and its lines).
        // The row stays for audit; a decided claim cannot be
        // cancelled — REJECTED is the approver's terminal state.
        await repo.softDeleteExpenseClaimLinesForClaim(orgId, id, tx)
        const deleted = await repo.softDeleteExpenseClaim(orgId, id, tx)
        if (!deleted) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        return { ok: true, value: deleted }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseClaimDto(outcome.value, [])
    await audit(orgId, actorId, EXPENSE_CLAIM_AUDIT_EVENTS.UPDATED, id, {
      status: "CANCELLED",
      note: input.note ?? null,
    })
    return ok({ data: { claim: dto }, msg: "Expense claim cancelled" })
  }

  async function reimburseExpenseClaim(
    actorId: string,
    orgId: string,
    claimId: string,
    input: ReimburseExpenseClaimInput
  ): Promise<Result<DecideExpenseClaimResponse, Code>> {
    if (!(await can(actorId, P.CLAIM_REIMBURSE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{
          claim: HrExpenseClaim
          journalEntryId: string | null
        }>
      > => {
        const current = await repo.findExpenseClaimById(orgId, claimId, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        if (!(await isClaimVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_EXPENSE_CLAIM_FORBIDDEN)
        }
        if (current.status !== "APPROVED") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE,
            "Only an approved expense claim can be reimbursed"
          )
        }
        // AC4 — reimbursement through payroll is refused until payroll
        // (#469) merges: the payslip earning line cannot be proven
        // until then. Never silently post it elsewhere.
        if (input.method === "PAYROLL") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED,
            "Reimbursement through payroll is not available yet: payroll has not been set up"
          )
        }
        // A posting failure rolls the status change back (#963):
        // the claim stays APPROVED until the journal is durable.
        const reimbursed = await repo.updateExpenseClaim(
          orgId,
          claimId,
          {
            status: "REIMBURSED",
            reimbursedAt: new Date(),
            reimbursementMethod: input.method,
          },
          tx
        )
        if (!reimbursed) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        const date = await postingDate(orgId, tx)
        const posted = await postEvent(
          orgId,
          actorId,
          {
            event: "expense_reimbursement",
            sourceId: claimId,
            date,
            amountMinor: String(reimbursed.totalAmountMinor),
            method: input.method === "CASH" ? "cash" : "bank",
            paymentAccountId: input.paymentAccountId ?? undefined,
          },
          tx
        )
        if (!posted.ok) rollback(posted)
        return {
          ok: true,
          value: {
            claim: reimbursed,
            journalEntryId: posted.value.journalEntryId,
          },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { claim, journalEntryId } = outcome.value
    const dto = await claimDto(orgId, claim)
    await audit(
      orgId,
      actorId,
      EXPENSE_CLAIM_AUDIT_EVENTS.REIMBURSED,
      claim.id,
      {
        method: input.method,
        journalEntryId,
      }
    )
    return ok({ data: { claim: dto }, msg: "Expense claim reimbursed" })
  }

  /**
   * Repair path (#963): re-run the deterministic approval posting
   * events for an APPROVED claim, plus the reimbursement event for
   * a REIMBURSED claim, so a claim diverged by the old status-first
   * order gains its missing journal. Already-posted events are
   * duplicate-source successes, so this is safe to repeat. No
   * status change; a posting failure rolls back any journals
   * posted earlier in this repair.
   */
  async function repostExpenseClaimPosting(
    actorId: string,
    orgId: string,
    claimId: string,
    input: RepostExpenseClaimPostingInput
  ): Promise<Result<DecideExpenseClaimResponse, Code>> {
    if (!(await can(actorId, P.JOURNAL_POSTING, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{ claim: HrExpenseClaim; journalEntryIds: string[] }>
      > => {
        const current = await repo.findExpenseClaimById(orgId, claimId, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
            "Expense claim not found"
          )
        }
        if (!(await isClaimVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_EXPENSE_CLAIM_FORBIDDEN)
        }
        if (current.status !== "APPROVED" && current.status !== "REIMBURSED") {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE,
            "Only an approved or reimbursed expense claim has a posting to repair"
          )
        }
        if (
          current.status === "REIMBURSED" &&
          current.reimbursementMethod === "PAYROLL"
        ) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED,
            "Reimbursement through payroll is not available yet: payroll has not been set up"
          )
        }
        if (current.status === "REIMBURSED" && !input.paymentAccountId) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE,
            "paymentAccountId is required to repair a reimbursed claim: the account originally used is not stored on the claim"
          )
        }
        const lines = await repo.listExpenseClaimLines(orgId, claimId, tx)
        const byKey = new Map<AccountMappingKey, string>()
        for (const line of lines) {
          const category = await repo.findExpenseCategoryById(
            orgId,
            line.expenseCategoryId,
            tx
          )
          if (!category) {
            return stop(
              ExpenseErrorCode.HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND,
              "Expense category not found"
            )
          }
          const key = (category.expenseMappingKey ??
            "GENERAL_EXPENSES") as AccountMappingKey
          byKey.set(
            key,
            sumAmountsMinor([byKey.get(key) ?? "0", String(line.amountMinor)])
          )
        }
        const date = await postingDate(orgId, tx)
        const journalEntryIds: string[] = []
        for (const [key, amountMinor] of byKey) {
          const posted = await postEvent(
            orgId,
            actorId,
            {
              event: "expense_claim_approved",
              sourceId: expenseJournalSourceId(`${claimId}:${key}`),
              sourceRef: claimId,
              date,
              amountMinor,
              expenseMappingKey: key,
            },
            tx
          )
          if (!posted.ok) rollback(posted)
          if (posted.value.journalEntryId) {
            journalEntryIds.push(posted.value.journalEntryId)
          }
        }
        if (current.status === "REIMBURSED") {
          const posted = await postEvent(
            orgId,
            actorId,
            {
              event: "expense_reimbursement",
              sourceId: claimId,
              date,
              amountMinor: String(current.totalAmountMinor),
              method: current.reimbursementMethod === "CASH" ? "cash" : "bank",
              paymentAccountId: input.paymentAccountId ?? undefined,
            },
            tx
          )
          if (!posted.ok) rollback(posted)
          if (posted.value.journalEntryId) {
            journalEntryIds.push(posted.value.journalEntryId)
          }
        }
        return { ok: true, value: { claim: current, journalEntryIds } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = await claimDto(orgId, outcome.value.claim)
    await audit(orgId, actorId, EXPENSE_CLAIM_AUDIT_EVENTS.UPDATED, claimId, {
      repostPosting: true,
      journalEntryIds: outcome.value.journalEntryIds,
    })
    return ok({ data: { claim: dto }, msg: "Expense claim posting repaired" })
  }

  /* ---------------------------------------------------------- advance */

  async function createExpenseAdvance(
    actorId: string,
    orgId: string,
    input: CreateExpenseAdvanceInput
  ): Promise<Result<ExpenseAdvanceDto, Code>> {
    if (!(await can(actorId, P.ADVANCE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_ADVANCE_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    if (!(await isEmployeeVisible(orgId, input.employeeId, resolved))) {
      return toFailure(scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN))
    }
    // Defense: the schema already enforces a positive amount.
    if (BigInt(input.amountMinor) <= 0n) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_ADVANCE_INVALID_AMOUNT,
          "The advance amount must be greater than zero"
        )
      )
    }

    const row = await repo.insertExpenseAdvance(orgId, {
      employeeId: input.employeeId,
      amountMinor: minorToNumber(input.amountMinor),
      settledAmountMinor: 0,
      currency: input.currency,
      purpose: input.purpose,
      status: "DRAFT",
      requestedBy: actorId,
      decidedBy: null,
      decisionNote: null,
      decidedAt: null,
      givenAt: null,
      settledAt: null,
    })
    const dto = toExpenseAdvanceDto(row)
    await audit(orgId, actorId, EXPENSE_ADVANCE_AUDIT_EVENTS.CREATED, dto.id, {
      employeeId: dto.employeeId,
      amountMinor: dto.amountMinor,
    })
    return ok({ data: dto, msg: "Advance created" })
  }

  async function getExpenseAdvance(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ExpenseAdvanceDto, Code>> {
    if (!(await can(actorId, P.ADVANCE_READ, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const row = await repo.findExpenseAdvanceById(orgId, id)
    if (!row || !(await isAdvanceVisible(orgId, row, resolved))) {
      return toFailure(
        stop(ExpenseErrorCode.HR_ADVANCE_NOT_FOUND, "Advance not found")
      )
    }
    return ok({ data: toExpenseAdvanceDto(row), msg: "Advance retrieved" })
  }

  async function listExpenseAdvances(
    actorId: string,
    orgId: string,
    query: ExpenseAdvanceOffsetListQuery
  ): Promise<Result<ExpenseAdvanceOffsetListResponse, Code>> {
    if (!(await can(actorId, P.ADVANCE_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const employeeIds = await scopeEmployeeIds(orgId, resolved)
    const { rows, total } = await repo.listExpenseAdvances(orgId, {
      employeeId: query.employeeId,
      employeeIds,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toExpenseAdvanceDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Advances retrieved",
    })
  }

  async function updateExpenseAdvance(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateExpenseAdvanceInput
  ): Promise<Result<ExpenseAdvanceDto, Code>> {
    if (!(await can(actorId, P.ADVANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrAdvance>> => {
        const current = await repo.findExpenseAdvanceById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (!(await isAdvanceVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN)
        }
        if (current.status !== "DRAFT") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "Only a draft advance can be changed"
          )
        }
        const patch: ExpenseAdvancePatch = {}
        if (input.amountMinor !== undefined)
          patch.amountMinor = minorToNumber(input.amountMinor)
        if (input.currency !== undefined) patch.currency = input.currency
        if (input.purpose !== undefined) patch.purpose = input.purpose
        const updated = await repo.updateExpenseAdvance(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseAdvanceDto(outcome.value)
    await audit(orgId, actorId, EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateExpenseAdvanceInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Advance updated" })
  }

  async function submitExpenseAdvance(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ExpenseAdvanceDto, Code>> {
    if (!(await can(actorId, P.ADVANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrAdvance>> => {
        const current = await repo.findExpenseAdvanceById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (!(await isAdvanceVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN)
        }
        if (current.status !== "DRAFT") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "Only a draft advance can be submitted"
          )
        }
        const updated = await repo.updateExpenseAdvance(
          orgId,
          id,
          { status: "SUBMITTED" },
          tx
        )
        if (!updated) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseAdvanceDto(outcome.value)
    await audit(orgId, actorId, EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED, id, {
      status: "SUBMITTED",
    })
    return ok({ data: dto, msg: "Advance submitted" })
  }

  async function decideExpenseAdvance(
    actorId: string,
    orgId: string,
    advanceId: string,
    input: DecideExpenseAdvanceInput
  ): Promise<Result<DecideExpenseAdvanceResponse, Code>> {
    if (!(await can(actorId, P.ADVANCE_APPROVE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrAdvance>> => {
        const current = await repo.findExpenseAdvanceById(
          orgId,
          advanceId,
          tx,
          {
            lock: true,
          }
        )
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (current.status === "APPROVED" || current.status === "REJECTED") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_ALREADY_DECIDED,
            "This advance has already been decided"
          )
        }
        if (current.status !== "SUBMITTED") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "This advance is not waiting for a decision"
          )
        }
        // H12 — nobody approves their own advance.
        if (current.requestedBy === actorId) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_SELF_APPROVAL,
            "You cannot approve your own advance"
          )
        }
        const decided = await repo.updateExpenseAdvance(
          orgId,
          advanceId,
          {
            status: input.decision,
            decidedBy: actorId,
            decidedAt: new Date(),
            decisionNote: input.note ?? null,
          },
          tx
        )
        if (!decided) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        return { ok: true, value: decided }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseAdvanceDto(outcome.value)
    if (input.decision === "APPROVED") {
      // Approving an advance posts nothing: the money moves at give.
      await audit(
        orgId,
        actorId,
        EXPENSE_ADVANCE_AUDIT_EVENTS.APPROVED,
        advanceId,
        {
          employeeId: outcome.value.employeeId,
          amountMinor: dto.amountMinor,
        }
      )
      return ok({ data: { advance: dto }, msg: "Advance approved" })
    }
    // D-LVE-8 — a REJECTED decision logs `hr_advance.updated`.
    await audit(
      orgId,
      actorId,
      EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED,
      advanceId,
      {
        decision: "REJECTED",
      }
    )
    return ok({ data: { advance: dto }, msg: "Advance rejected" })
  }

  async function cancelExpenseAdvance(
    actorId: string,
    orgId: string,
    id: string,
    input: CancelExpenseAdvanceInput
  ): Promise<Result<DecideExpenseAdvanceResponse, Code>> {
    if (!(await can(actorId, P.ADVANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrAdvance>> => {
        const current = await repo.findExpenseAdvanceById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (!(await isAdvanceVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN)
        }
        if (current.status !== "DRAFT" && current.status !== "SUBMITTED") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "This advance can no longer be cancelled"
          )
        }
        // No CANCELLED status exists: cancelling a DRAFT / SUBMITTED
        // advance soft-deletes it (see cancelExpenseClaim).
        const deleted = await repo.softDeleteExpenseAdvance(orgId, id, tx)
        if (!deleted) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        return { ok: true, value: deleted }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseAdvanceDto(outcome.value)
    await audit(orgId, actorId, EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED, id, {
      status: "CANCELLED",
      note: input.note ?? null,
    })
    return ok({ data: { advance: dto }, msg: "Advance cancelled" })
  }

  async function giveExpenseAdvance(
    actorId: string,
    orgId: string,
    advanceId: string,
    input: GiveExpenseAdvanceInput
  ): Promise<Result<DecideExpenseAdvanceResponse, Code>> {
    if (!(await can(actorId, P.ADVANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{
          advance: HrAdvance
          journalEntryId: string | null
        }>
      > => {
        const current = await repo.findExpenseAdvanceById(
          orgId,
          advanceId,
          tx,
          {
            lock: true,
          }
        )
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (!(await isAdvanceVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN)
        }
        if (current.status !== "APPROVED") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "Only an approved advance can be given"
          )
        }
        // A posting failure rolls the status change back (#963):
        // the advance stays APPROVED until the journal is durable.
        const given = await repo.updateExpenseAdvance(
          orgId,
          advanceId,
          { status: "GIVEN", givenAt: new Date() },
          tx
        )
        if (!given) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        const date = await postingDate(orgId, tx)
        const posted = await postEvent(
          orgId,
          actorId,
          {
            event: "employee_advance_given",
            sourceId: advanceId,
            date,
            amountMinor: String(given.amountMinor),
            method: input.method === "CASH" ? "cash" : "bank",
            paymentAccountId: input.paymentAccountId ?? undefined,
          },
          tx
        )
        if (!posted.ok) rollback(posted)
        return {
          ok: true,
          value: {
            advance: given,
            journalEntryId: posted.value.journalEntryId,
          },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { advance, journalEntryId } = outcome.value
    const dto = toExpenseAdvanceDto(advance)
    // D-EXP-2 — giving logs `hr_advance.updated`: the registry has no
    // `give` action.
    await audit(
      orgId,
      actorId,
      EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED,
      advanceId,
      {
        status: "GIVEN",
        method: input.method,
        journalEntryId,
      }
    )
    return ok({ data: { advance: dto }, msg: "Advance given" })
  }

  async function settleExpenseAdvance(
    actorId: string,
    orgId: string,
    advanceId: string,
    input: SettleExpenseAdvanceInput
  ): Promise<Result<DecideExpenseAdvanceResponse, Code>> {
    if (!(await can(actorId, P.ADVANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{
          advance: HrAdvance
          journalEntryId: string | null
          thresholdExceeded: boolean
        }>
      > => {
        const current = await repo.findExpenseAdvanceById(
          orgId,
          advanceId,
          tx,
          {
            lock: true,
          }
        )
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (!(await isAdvanceVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN)
        }
        if (current.status !== "GIVEN") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "Only a given advance can be settled"
          )
        }
        const category = await repo.findExpenseCategoryById(
          orgId,
          input.categoryId,
          tx
        )
        if (!category) {
          return stop(
            ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND,
            "Expense category not found"
          )
        }
        // Defense: the schema already enforces a positive amount.
        if (BigInt(input.amountMinor) <= 0n) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_AMOUNT,
            "The advance amount must be greater than zero"
          )
        }
        const balanceMinor = advanceBalanceMinor(
          String(current.amountMinor),
          String(current.settledAmountMinor)
        )
        if (BigInt(input.amountMinor) > BigInt(balanceMinor)) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_SETTLEMENT_EXCEEDS_BALANCE,
            "The settlement is larger than the advance balance"
          )
        }
        const newSettledMinor = (
          BigInt(current.settledAmountMinor) + BigInt(input.amountMinor)
        ).toString()
        const fullySettled =
          BigInt(newSettledMinor) >= BigInt(current.amountMinor)
        // A posting failure rolls the settled amount back (#963),
        // so a retry settles once, under the same source id.
        const settled = await repo.updateExpenseAdvance(
          orgId,
          advanceId,
          {
            settledAmountMinor: minorToNumber(newSettledMinor),
            ...(fullySettled
              ? { status: "SETTLED", settledAt: new Date() }
              : {}),
          },
          tx
        )
        if (!settled) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        const date = await postingDate(orgId, tx)
        const key = (category.expenseMappingKey ??
          "GENERAL_EXPENSES") as AccountMappingKey
        const posted = await postEvent(
          orgId,
          actorId,
          {
            event: "employee_advance_settled",
            sourceId: expenseJournalSourceId(`${advanceId}:${newSettledMinor}`),
            sourceRef: advanceId,
            date,
            amountMinor: input.amountMinor,
            expenseMappingKey: key,
          },
          tx
        )
        const thresholdExceeded = exceedsApprovalThreshold(
          input.amountMinor,
          category.approvalThresholdMinor === null
            ? null
            : String(category.approvalThresholdMinor)
        )
        if (!posted.ok) rollback(posted)
        return {
          ok: true,
          value: {
            advance: settled,
            journalEntryId: posted.value.journalEntryId,
            thresholdExceeded,
          },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { advance, journalEntryId, thresholdExceeded } = outcome.value
    const dto = toExpenseAdvanceDto(advance)
    // D-EXP-2 — settling logs `hr_advance.updated`: the registry has
    // no `settle` action.
    await audit(
      orgId,
      actorId,
      EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED,
      advanceId,
      {
        status: advance.status,
        settledAmountMinor: dto.settledAmountMinor,
        categoryId: input.categoryId,
        expenseDate: input.expenseDate,
        journalEntryId,
        thresholdExceeded,
      }
    )
    return ok({
      data: { advance: dto },
      msg:
        advance.status === "SETTLED"
          ? "Advance settled"
          : "Advance partially settled",
    })
  }

  async function recoverExpenseAdvance(
    actorId: string,
    orgId: string,
    advanceId: string,
    input: RecoverExpenseAdvanceInput
  ): Promise<Result<DecideExpenseAdvanceResponse, Code>> {
    if (!(await can(actorId, P.ADVANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{
          advance: HrAdvance
          journalEntryId: string | null
          recoveredAmountMinor: string
        }>
      > => {
        const current = await repo.findExpenseAdvanceById(
          orgId,
          advanceId,
          tx,
          {
            lock: true,
          }
        )
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (!(await isAdvanceVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN)
        }
        if (current.status !== "GIVEN") {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "Only a given advance can be recovered"
          )
        }
        const balanceMinor = advanceBalanceMinor(
          String(current.amountMinor),
          String(current.settledAmountMinor)
        )
        // The journal posts for the FULL remaining balance; a
        // posting failure rolls the status change back (#963), so
        // the advance stays GIVEN. Recovery through payroll stays
        // inside the payroll
        // journal and never calls this route (D-EXP-3).
        const recovered = await repo.updateExpenseAdvance(
          orgId,
          advanceId,
          { status: "RECOVERED" },
          tx
        )
        if (!recovered) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        const date = await postingDate(orgId, tx)
        const posted = await postEvent(
          orgId,
          actorId,
          {
            event: "employee_advance_recovered",
            sourceId: advanceId,
            date,
            amountMinor: balanceMinor,
            method: input.method === "CASH" ? "cash" : "bank",
            paymentAccountId: input.paymentAccountId ?? undefined,
          },
          tx
        )
        if (!posted.ok) rollback(posted)
        return {
          ok: true,
          value: {
            advance: recovered,
            journalEntryId: posted.value.journalEntryId,
            recoveredAmountMinor: balanceMinor,
          },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { advance, journalEntryId, recoveredAmountMinor } = outcome.value
    const dto = toExpenseAdvanceDto(advance)
    // D-EXP-2 — recovering logs `hr_advance.updated`: the registry
    // has no `recover` action.
    await audit(
      orgId,
      actorId,
      EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED,
      advanceId,
      {
        status: "RECOVERED",
        method: input.method,
        recoveredAmountMinor,
        journalEntryId,
      }
    )
    return ok({ data: { advance: dto }, msg: "Advance recovered" })
  }

  /**
   * Repair path (#963): re-run the deterministic given event for a
   * GIVEN / SETTLED / RECOVERED advance, one settlement event when
   * its amount, category and settled-total-after are supplied, and
   * the recovered event for a RECOVERED advance. Method and payment
   * account are not stored on the advance, so the caller supplies
   * the ones originally used. Already-posted events are
   * duplicate-source successes; no status change.
   */
  async function repostExpenseAdvancePosting(
    actorId: string,
    orgId: string,
    advanceId: string,
    input: RepostExpenseAdvancePostingInput
  ): Promise<Result<DecideExpenseAdvanceResponse, Code>> {
    if (!(await can(actorId, P.JOURNAL_POSTING, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_ADVANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.ADVANCE_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{ advance: HrAdvance; journalEntryIds: string[] }>
      > => {
        const current = await repo.findExpenseAdvanceById(
          orgId,
          advanceId,
          tx,
          {
            lock: true,
          }
        )
        if (!current) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_NOT_FOUND,
            "Advance not found"
          )
        }
        if (!(await isAdvanceVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_ADVANCE_FORBIDDEN)
        }
        if (
          current.status !== "GIVEN" &&
          current.status !== "SETTLED" &&
          current.status !== "RECOVERED"
        ) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
            "Only a given, settled or recovered advance has a posting to repair"
          )
        }
        const settlementFields = [
          input.settlementAmountMinor,
          input.settlementCategoryId,
          input.settledTotalAfterMinor,
        ]
        const hasSettlement = settlementFields.some((v) => v !== undefined)
        if (hasSettlement && settlementFields.some((v) => v === undefined)) {
          return stop(
            ExpenseErrorCode.HR_ADVANCE_INVALID_AMOUNT,
            "Settlement repair needs amount, category and settled total after"
          )
        }
        let settlementKey: AccountMappingKey | null = null
        if (hasSettlement) {
          if (
            BigInt(input.settledTotalAfterMinor!) >
              BigInt(current.settledAmountMinor) ||
            BigInt(input.settlementAmountMinor!) >
              BigInt(input.settledTotalAfterMinor!)
          ) {
            return stop(
              ExpenseErrorCode.HR_ADVANCE_SETTLEMENT_EXCEEDS_BALANCE,
              "The settlement repair is larger than the settled amount"
            )
          }
          const category = await repo.findExpenseCategoryById(
            orgId,
            input.settlementCategoryId!,
            tx
          )
          if (!category) {
            return stop(
              ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND,
              "Expense category not found"
            )
          }
          settlementKey = (category.expenseMappingKey ??
            "GENERAL_EXPENSES") as AccountMappingKey
        }
        const date = await postingDate(orgId, tx)
        const journalEntryIds: string[] = []
        const post = async (event: PostBusinessEventInput) => {
          const posted = await postEvent(orgId, actorId, event, tx)
          if (!posted.ok) rollback(posted)
          if (posted.value.journalEntryId) {
            journalEntryIds.push(posted.value.journalEntryId)
          }
        }
        await post({
          event: "employee_advance_given",
          sourceId: advanceId,
          date,
          amountMinor: String(current.amountMinor),
          method: input.method === "CASH" ? "cash" : "bank",
          paymentAccountId: input.paymentAccountId ?? undefined,
        })
        if (hasSettlement && settlementKey) {
          await post({
            event: "employee_advance_settled",
            sourceId: expenseJournalSourceId(
              `${advanceId}:${input.settledTotalAfterMinor}`
            ),
            sourceRef: advanceId,
            date,
            amountMinor: input.settlementAmountMinor!,
            expenseMappingKey: settlementKey,
          })
        }
        if (current.status === "RECOVERED") {
          await post({
            event: "employee_advance_recovered",
            sourceId: advanceId,
            date,
            amountMinor: advanceBalanceMinor(
              String(current.amountMinor),
              String(current.settledAmountMinor)
            ),
            method: input.method === "CASH" ? "cash" : "bank",
            paymentAccountId: input.paymentAccountId ?? undefined,
          })
        }
        return { ok: true, value: { advance: current, journalEntryIds } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseAdvanceDto(outcome.value.advance)
    await audit(
      orgId,
      actorId,
      EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED,
      advanceId,
      {
        repostPosting: true,
        journalEntryIds: outcome.value.journalEntryIds,
      }
    )
    return ok({ data: { advance: dto }, msg: "Advance posting repaired" })
  }

  /**
   * Payroll seam (unrouted, #469): a payroll run recovering an
   * advance marks it RECOVERED in its own transaction. No permission,
   * gate or scope — payroll owns the call — and no journal is posted
   * here: the payroll journal covers the money.
   */
  async function markAdvanceRecovered(
    actorId: string,
    orgId: string,
    advanceId: string,
    tx?: Tx
  ): Promise<Result<ExpenseAdvanceDto, Code>> {
    const run = async (t?: Tx): Promise<Outcome<HrAdvance>> => {
      const current = await repo.findExpenseAdvanceById(orgId, advanceId, t, {
        lock: true,
      })
      if (!current) {
        return stop(ExpenseErrorCode.HR_ADVANCE_NOT_FOUND, "Advance not found")
      }
      if (current.status !== "GIVEN") {
        return stop(
          ExpenseErrorCode.HR_ADVANCE_INVALID_STATE,
          "Only a given advance can be recovered"
        )
      }
      const updated = await repo.updateExpenseAdvance(
        orgId,
        advanceId,
        { status: "RECOVERED" },
        t
      )
      if (!updated) {
        return stop(ExpenseErrorCode.HR_ADVANCE_NOT_FOUND, "Advance not found")
      }
      return { ok: true, value: updated }
    }
    const outcome = tx ? await run(tx) : await repo.transaction(run)
    if (!outcome.ok) return toFailure(outcome)
    await audit(
      orgId,
      actorId,
      EXPENSE_ADVANCE_AUDIT_EVENTS.UPDATED,
      advanceId,
      {
        status: "RECOVERED",
        source: "payroll",
      }
    )
    return ok({
      data: toExpenseAdvanceDto(outcome.value),
      msg: "Advance recovered through payroll",
    })
  }

  /* ---------------------------------------------------------- loan */

  async function createExpenseLoan(
    actorId: string,
    orgId: string,
    input: CreateExpenseLoanInput
  ): Promise<Result<ExpenseLoanDto, Code>> {
    if (!(await can(actorId, P.LOAN_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_LOAN_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(ExpenseErrorCode.HR_LOAN_EMPLOYEE_NOT_FOUND, "Employee not found")
      )
    }
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    if (!(await isEmployeeVisible(orgId, input.employeeId, resolved))) {
      return toFailure(scopeForbidden(ExpenseErrorCode.HR_LOAN_FORBIDDEN))
    }
    // Defense: the schema already enforces a positive principal and
    // a count in 1..120.
    if (BigInt(input.principalMinor) <= 0n) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_LOAN_INVALID_AMOUNT,
          "The loan amount must be greater than zero"
        )
      )
    }
    if (
      input.installmentCount < 1 ||
      input.installmentCount > 120 ||
      BigInt(input.principalMinor) < BigInt(input.installmentCount)
    ) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_LOAN_INVALID_INSTALLMENTS,
          "The principal must fund at least one minor unit per installment"
        )
      )
    }

    const row = await repo.insertExpenseLoan(orgId, {
      employeeId: input.employeeId,
      principalMinor: minorToNumber(input.principalMinor),
      installmentCount: input.installmentCount,
      currency: input.currency,
      purpose: input.purpose,
      firstDueDate: input.firstDueDate,
      status: "DRAFT",
      requestedBy: actorId,
      decidedBy: null,
      decisionNote: null,
      decidedAt: null,
      disbursedAt: null,
    })
    const dto = toExpenseLoanDto(row, [])
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.CREATED, dto.id, {
      employeeId: dto.employeeId,
      principalMinor: dto.principalMinor,
      installmentCount: dto.installmentCount,
    })
    return ok({ data: dto, msg: "Loan created" })
  }

  async function getExpenseLoan(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ExpenseLoanDto, Code>> {
    if (!(await can(actorId, P.LOAN_READ, orgId))) return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const row = await repo.findExpenseLoanById(orgId, id)
    if (!row || !(await isLoanVisible(orgId, row, resolved))) {
      return toFailure(
        stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
      )
    }
    return ok({ data: await loanDto(orgId, row), msg: "Loan retrieved" })
  }

  async function listExpenseLoans(
    actorId: string,
    orgId: string,
    query: ExpenseLoanOffsetListQuery
  ): Promise<Result<ExpenseLoanOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LOAN_LIST, orgId))) return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const employeeIds = await scopeEmployeeIds(orgId, resolved)
    const { rows, total } = await repo.listExpenseLoans(orgId, {
      employeeId: query.employeeId,
      employeeIds,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    const installments = await repo.listLoanInstallmentsByLoanIds(
      orgId,
      rows.map((r) => r.id)
    )
    const byLoan = new Map<string, HrLoanInstallment[]>()
    for (const installment of installments) {
      const arr = byLoan.get(installment.loanId) ?? []
      arr.push(installment)
      byLoan.set(installment.loanId, arr)
    }
    return ok({
      data: {
        items: rows.map((row) =>
          toExpenseLoanDto(row, byLoan.get(row.id) ?? [])
        ),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Loans retrieved",
    })
  }

  async function updateExpenseLoan(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateExpenseLoanInput
  ): Promise<Result<ExpenseLoanDto, Code>> {
    if (!(await can(actorId, P.LOAN_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_LOAN_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrLoan>> => {
        const current = await repo.findExpenseLoanById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        if (!(await isLoanVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_LOAN_FORBIDDEN)
        }
        if (current.status !== "DRAFT") {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_STATE,
            "Only a draft loan can be changed"
          )
        }
        const mergedPrincipal =
          input.principalMinor !== undefined
            ? input.principalMinor
            : String(current.principalMinor)
        const mergedCount =
          input.installmentCount !== undefined
            ? input.installmentCount
            : current.installmentCount
        if (
          BigInt(mergedPrincipal) <= 0n ||
          mergedCount < 1 ||
          mergedCount > 120 ||
          BigInt(mergedPrincipal) < BigInt(mergedCount)
        ) {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_INSTALLMENTS,
            "The principal must fund at least one minor unit per installment"
          )
        }
        const patch: ExpenseLoanPatch = {}
        if (input.principalMinor !== undefined)
          patch.principalMinor = minorToNumber(input.principalMinor)
        if (input.currency !== undefined) patch.currency = input.currency
        if (input.purpose !== undefined) patch.purpose = input.purpose
        if (input.installmentCount !== undefined)
          patch.installmentCount = input.installmentCount
        if (input.firstDueDate !== undefined)
          patch.firstDueDate = input.firstDueDate
        const updated = await repo.updateExpenseLoan(orgId, id, patch, tx)
        if (!updated) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = await loanDto(orgId, outcome.value)
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateExpenseLoanInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Loan updated" })
  }

  async function submitExpenseLoan(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ExpenseLoanDto, Code>> {
    if (!(await can(actorId, P.LOAN_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_LOAN_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrLoan>> => {
        const current = await repo.findExpenseLoanById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        if (!(await isLoanVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_LOAN_FORBIDDEN)
        }
        if (current.status !== "DRAFT") {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_STATE,
            "Only a draft loan can be submitted"
          )
        }
        const updated = await repo.updateExpenseLoan(
          orgId,
          id,
          { status: "SUBMITTED" },
          tx
        )
        if (!updated) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = await loanDto(orgId, outcome.value)
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.UPDATED, id, {
      status: "SUBMITTED",
    })
    return ok({ data: dto, msg: "Loan submitted" })
  }

  async function decideExpenseLoan(
    actorId: string,
    orgId: string,
    loanId: string,
    input: DecideExpenseLoanInput
  ): Promise<Result<DecideExpenseLoanResponse, Code>> {
    if (!(await can(actorId, P.LOAN_APPROVE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_LOAN_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (
        tx
      ): Promise<
        Outcome<{ loan: HrLoan; installments: HrLoanInstallment[] }>
      > => {
        const current = await repo.findExpenseLoanById(orgId, loanId, tx, {
          lock: true,
        })
        if (!current) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        if (current.status === "APPROVED" || current.status === "REJECTED") {
          return stop(
            ExpenseErrorCode.HR_LOAN_ALREADY_DECIDED,
            "This loan has already been decided"
          )
        }
        if (current.status !== "SUBMITTED") {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_STATE,
            "This loan is not waiting for a decision"
          )
        }
        // H12 — nobody approves their own loan.
        if (current.requestedBy === actorId) {
          return stop(
            ExpenseErrorCode.HR_LOAN_SELF_APPROVAL,
            "You cannot approve your own loan"
          )
        }
        const decided = await repo.updateExpenseLoan(
          orgId,
          loanId,
          {
            status: input.decision,
            decidedBy: actorId,
            decidedAt: new Date(),
            decisionNote: input.note ?? null,
          },
          tx
        )
        if (!decided) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        if (input.decision === "REJECTED") {
          // Rejecting creates no schedule: no installments, no money.
          return { ok: true, value: { loan: decided, installments: [] } }
        }
        // R3 — approval creates the installment schedule: one PENDING
        // row per installment, starting at `firstDueDate`. The
        // principal-vs-count guard ran at create/update; re-check
        // here so a schedule can never be unbuildable.
        if (BigInt(decided.principalMinor) < BigInt(decided.installmentCount)) {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_INSTALLMENTS,
            "The principal must fund at least one minor unit per installment"
          )
        }
        const schedule = buildInstallmentSchedule(
          String(decided.principalMinor),
          decided.installmentCount,
          decided.firstDueDate
        )
        const installments = await repo.insertLoanInstallments(
          orgId,
          loanId,
          schedule.map((s) => ({
            sequence: s.sequence,
            dueDate: s.dueDate,
            amountMinor: minorToNumber(s.amountMinor),
            status: "PENDING",
            paidAt: null,
            payrollRunId: null,
          })),
          tx
        )
        return { ok: true, value: { loan: decided, installments } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseLoanDto(outcome.value.loan, outcome.value.installments)
    if (input.decision === "APPROVED") {
      // Approving a loan posts nothing: the money moves at disburse.
      await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.APPROVED, loanId, {
        employeeId: outcome.value.loan.employeeId,
        principalMinor: dto.principalMinor,
        installmentCount: dto.installmentCount,
      })
      return ok({ data: { loan: dto }, msg: "Loan approved" })
    }
    // D-LVE-8 — a REJECTED decision logs `hr_loan.updated`.
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.UPDATED, loanId, {
      decision: "REJECTED",
    })
    return ok({ data: { loan: dto }, msg: "Loan rejected" })
  }

  async function cancelExpenseLoan(
    actorId: string,
    orgId: string,
    id: string,
    input: CancelExpenseLoanInput
  ): Promise<Result<DecideExpenseLoanResponse, Code>> {
    if (!(await can(actorId, P.LOAN_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_LOAN_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrLoan>> => {
        const current = await repo.findExpenseLoanById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        if (!(await isLoanVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_LOAN_FORBIDDEN)
        }
        if (current.status !== "DRAFT" && current.status !== "SUBMITTED") {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_STATE,
            "This loan can no longer be cancelled"
          )
        }
        // No CANCELLED status exists: cancelling a DRAFT / SUBMITTED
        // loan soft-deletes it (see cancelExpenseClaim).
        const deleted = await repo.softDeleteExpenseLoan(orgId, id, tx)
        if (!deleted) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        return { ok: true, value: deleted }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toExpenseLoanDto(outcome.value, [])
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.UPDATED, id, {
      status: "CANCELLED",
      note: input.note ?? null,
    })
    return ok({ data: { loan: dto }, msg: "Loan cancelled" })
  }

  async function disburseExpenseLoan(
    actorId: string,
    orgId: string,
    loanId: string,
    input: DisburseExpenseLoanInput
  ): Promise<Result<DecideExpenseLoanResponse, Code>> {
    if (!(await can(actorId, P.LOAN_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_LOAN_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<
        Outcome<{
          loan: HrLoan
          journalEntryId: string | null
        }>
      > => {
        const current = await repo.findExpenseLoanById(orgId, loanId, tx, {
          lock: true,
        })
        if (!current) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        if (!(await isLoanVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_LOAN_FORBIDDEN)
        }
        if (current.status !== "APPROVED") {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_STATE,
            "Only an approved loan can be disbursed"
          )
        }
        // A posting failure rolls the status change back (#963):
        // the loan stays APPROVED until the journal is durable.
        const disbursed = await repo.updateExpenseLoan(
          orgId,
          loanId,
          { status: "DISBURSED", disbursedAt: new Date() },
          tx
        )
        if (!disbursed) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        const date = await postingDate(orgId, tx)
        const posted = await postEvent(
          orgId,
          actorId,
          {
            event: "employee_loan_disbursed",
            sourceId: loanId,
            date,
            amountMinor: String(disbursed.principalMinor),
            method: input.method === "CASH" ? "cash" : "bank",
            paymentAccountId: input.paymentAccountId ?? undefined,
          },
          tx
        )
        if (!posted.ok) rollback(posted)
        return {
          ok: true,
          value: {
            loan: disbursed,
            journalEntryId: posted.value.journalEntryId,
          },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { loan, journalEntryId } = outcome.value
    const dto = await loanDto(orgId, loan)
    // D-EXP-2 — disbursing logs `hr_loan.updated`: the registry has
    // no `disburse` action.
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.UPDATED, loanId, {
      status: "DISBURSED",
      method: input.method,
      journalEntryId,
    })
    return ok({ data: { loan: dto }, msg: "Loan disbursed" })
  }

  /**
   * Repair path (#963): re-run the deterministic disbursement
   * event for a DISBURSED loan with the method and payment account
   * originally used (neither is stored on the loan).
   * Already-posted events are duplicate-source successes; no
   * status change.
   */
  async function repostExpenseLoanPosting(
    actorId: string,
    orgId: string,
    loanId: string,
    input: RepostExpenseLoanPostingInput
  ): Promise<Result<DecideExpenseLoanResponse, Code>> {
    if (!(await can(actorId, P.JOURNAL_POSTING, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      ExpenseErrorCode.HR_LOAN_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const outcome = await transact(
      async (
        tx
      ): Promise<Outcome<{ loan: HrLoan; journalEntryId: string | null }>> => {
        const current = await repo.findExpenseLoanById(orgId, loanId, tx, {
          lock: true,
        })
        if (!current) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        if (!(await isLoanVisible(orgId, current, resolved))) {
          return scopeForbidden(ExpenseErrorCode.HR_LOAN_FORBIDDEN)
        }
        if (current.status !== "DISBURSED" && current.status !== "REPAID") {
          return stop(
            ExpenseErrorCode.HR_LOAN_INVALID_STATE,
            "Only a disbursed or repaid loan has a posting to repair"
          )
        }
        const date = await postingDate(orgId, tx)
        const posted = await postEvent(
          orgId,
          actorId,
          {
            event: "employee_loan_disbursed",
            sourceId: loanId,
            date,
            amountMinor: String(current.principalMinor),
            method: input.method === "CASH" ? "cash" : "bank",
            paymentAccountId: input.paymentAccountId ?? undefined,
          },
          tx
        )
        if (!posted.ok) rollback(posted)
        return {
          ok: true,
          value: { loan: current, journalEntryId: posted.value.journalEntryId },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = await loanDto(orgId, outcome.value.loan)
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.UPDATED, loanId, {
      repostPosting: true,
      journalEntryId: outcome.value.journalEntryId,
    })
    return ok({ data: { loan: dto }, msg: "Loan posting repaired" })
  }

  async function listExpenseLoanInstallments(
    actorId: string,
    orgId: string,
    loanId: string,
    query: ExpenseLoanInstallmentOffsetListQuery
  ): Promise<Result<ExpenseLoanInstallmentOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LOAN_READ, orgId))) return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.LOAN_READ_ALL
    )
    const loan = await repo.findExpenseLoanById(orgId, loanId)
    if (!loan || !(await isLoanVisible(orgId, loan, resolved))) {
      return toFailure(
        stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
      )
    }
    const { rows, total } = await repo.listLoanInstallments(orgId, loanId, {
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toExpenseLoanInstallmentDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Loan installments retrieved",
    })
  }

  /**
   * Payroll seam (unrouted, #469): a payroll run marks one installment
   * PAID in the same transaction as the run's approval. No permission,
   * gate or scope — payroll owns the call — and no journal is posted
   * here: the payroll journal covers the money. The loan flips to
   * REPAID when the last installment is paid. The loan must already
   * be DISBURSED: payroll never deducts for money that has not gone out.
   */
  async function markLoanInstallmentPaid(
    actorId: string,
    orgId: string,
    loanId: string,
    installmentId: string,
    payrollRunId: string,
    tx?: Tx
  ): Promise<Result<ExpenseLoanDto, Code>> {
    const run = async (t?: Tx): Promise<Outcome<HrLoan>> => {
      const loan = await repo.findExpenseLoanById(orgId, loanId, t, {
        lock: true,
      })
      if (!loan) {
        return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
      }
      const installment = await repo.findLoanInstallmentById(
        orgId,
        installmentId,
        t,
        { lock: true }
      )
      if (!installment || installment.loanId !== loanId) {
        return stop(
          ExpenseErrorCode.HR_LOAN_INSTALLMENT_NOT_FOUND,
          "Loan installment not found"
        )
      }
      if (installment.status !== "PENDING") {
        return stop(
          ExpenseErrorCode.HR_LOAN_INSTALLMENT_INVALID_STATE,
          "This installment cannot change state in this way"
        )
      }
      if (loan.status !== "DISBURSED") {
        return stop(
          ExpenseErrorCode.HR_LOAN_INVALID_STATE,
          "Only a disbursed loan has installments to pay"
        )
      }
      const paid = await repo.updateLoanInstallment(
        orgId,
        installmentId,
        { status: "PAID", paidAt: new Date(), payrollRunId },
        t
      )
      if (!paid) {
        return stop(
          ExpenseErrorCode.HR_LOAN_INSTALLMENT_NOT_FOUND,
          "Loan installment not found"
        )
      }
      const all = await repo.listAllLoanInstallments(orgId, loanId, t)
      if (all.every((i) => i.status === "PAID")) {
        const repaid = await repo.updateExpenseLoan(
          orgId,
          loanId,
          { status: "REPAID" },
          t
        )
        if (!repaid) {
          return stop(ExpenseErrorCode.HR_LOAN_NOT_FOUND, "Loan not found")
        }
        return { ok: true, value: repaid }
      }
      return { ok: true, value: loan }
    }
    const outcome = tx ? await run(tx) : await repo.transaction(run)
    if (!outcome.ok) return toFailure(outcome)
    const dto = await loanDto(orgId, outcome.value)
    await audit(orgId, actorId, EXPENSE_LOAN_AUDIT_EVENTS.UPDATED, loanId, {
      installmentId,
      payrollRunId,
      loanRepaid: dto.status === "REPAID",
    })
    return ok({ data: dto, msg: "Loan installment marked paid" })
  }

  /* ---------------------------------------------------------- employee balances */

  /**
   * The employee's open expense position (SPEC §7: employee statement
   * of balances). Permission: `list:hr-expense-claim` — no dedicated
   * balance permission exists in the registry; the balance is
   * claim-derived and the same list grant is the closest one. Reads
   * are not gated. Out-of-scope employees answer 404 (existence is
   * not leaked across scopes, leave precedent).
   */
  async function getExpenseEmployeeBalance(
    actorId: string,
    orgId: string,
    query: ExpenseEmployeeBalanceQuery
  ): Promise<Result<ExpenseEmployeeBalanceDto, Code>> {
    if (!(await can(actorId, P.CLAIM_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(
      actorId,
      orgId,
      P.CLAIM_READ_ALL
    )
    const employee = await repo.findEmployeeById(orgId, query.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    if (!(await isEmployeeVisible(orgId, query.employeeId, resolved))) {
      return toFailure(
        stop(
          ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND,
          "Expense claim not found"
        )
      )
    }
    const settings = await repo.getOrgSettings(orgId)
    // The org row always carries a default currency and a time zone;
    // the fallbacks are unreachable defense.
    const currency = settings?.defaultCurrency ?? "USD"
    const asOfDate =
      query.asOfDate ?? todayInTimezone(settings?.timezone ?? null)
    const [openClaims, unreimbursedApproved, openAdvances, openLoans] =
      await Promise.all([
        repo.sumOpenClaimsForEmployee(orgId, query.employeeId),
        repo.sumApprovedUnreimbursedForEmployee(orgId, query.employeeId),
        repo.sumOpenAdvancesForEmployee(orgId, query.employeeId),
        repo.sumOpenLoanOutstandingForEmployee(orgId, query.employeeId),
      ])
    return ok({
      data: toExpenseEmployeeBalanceDto({
        employeeId: query.employeeId,
        currency,
        openClaimsMinor: openClaims,
        unreimbursedApprovedMinor: unreimbursedApproved,
        openAdvancesMinor: openAdvances,
        openLoansMinor: openLoans,
        asOfDate,
      }),
      msg: "Expense balance retrieved",
    })
  }

  /* ------------------------------------------------------------------ canDisable */

  /**
   * Gate wiring (FEATURES-SPEC §6 by analogy, SPEC §2): whether
   * `hr_expenses` may be disabled for this organization. Blockers as
   * data:
   * - DRAFT claims / advances / loans: count + link to fix.
   * - SUBMITTED approvals waiting: count + link to fix.
   * - Dependent product modules still on: none in v1 — nothing
   *   hard-depends on `hr_expenses` yet (payroll only soft-depends
   *   on it), so the loop below is empty until a dependent lands.
   * - Orphaned records: none expected — employee/category links are
   *   soft references (plain uuids, no FK), so disabling cannot
   *   orphan a row; no blocker.
   * Disabling never deletes data and never rewrites records (H11);
   * re-enabling restores the exact prior state. No permission check
   * here: this is called by the feature-switch machinery, which owns
   * the toggle permission (attendance precedent).
   */
  async function canDisable(orgId: string): Promise<CanDisableResult> {
    const blockers: CanDisableBlocker[] = []

    const draftClaims = await repo.countDraftClaims(orgId)
    if (draftClaims > 0) {
      blockers.push({
        code: "HR_EXPENSE_HAS_DRAFT_CLAIMS",
        what: `${draftClaims} draft expense claim(s)`,
        howMany: draftClaims,
        link: "/hr/expenses?status=DRAFT",
      })
    }

    const pendingClaims = await repo.countSubmittedClaims(orgId)
    if (pendingClaims > 0) {
      blockers.push({
        code: "HR_EXPENSE_HAS_PENDING_CLAIMS",
        what: `${pendingClaims} pending expense claim(s)`,
        howMany: pendingClaims,
        link: "/hr/expenses?status=SUBMITTED",
      })
    }

    const draftAdvances = await repo.countDraftAdvances(orgId)
    if (draftAdvances > 0) {
      blockers.push({
        code: "HR_EXPENSE_HAS_DRAFT_ADVANCES",
        what: `${draftAdvances} draft advance(s)`,
        howMany: draftAdvances,
        link: "/hr/advances?status=DRAFT",
      })
    }

    const pendingAdvances = await repo.countSubmittedAdvances(orgId)
    if (pendingAdvances > 0) {
      blockers.push({
        code: "HR_EXPENSE_HAS_PENDING_ADVANCES",
        what: `${pendingAdvances} pending advance(s)`,
        howMany: pendingAdvances,
        link: "/hr/advances?status=SUBMITTED",
      })
    }

    const draftLoans = await repo.countDraftLoans(orgId)
    if (draftLoans > 0) {
      blockers.push({
        code: "HR_EXPENSE_HAS_DRAFT_LOANS",
        what: `${draftLoans} draft loan(s)`,
        howMany: draftLoans,
        link: "/hr/loans?status=DRAFT",
      })
    }

    const pendingLoans = await repo.countSubmittedLoans(orgId)
    if (pendingLoans > 0) {
      blockers.push({
        code: "HR_EXPENSE_HAS_PENDING_LOANS",
        what: `${pendingLoans} pending loan(s)`,
        howMany: pendingLoans,
        link: "/hr/loans?status=SUBMITTED",
      })
    }

    const states = await deps.modules.getModuleStates(orgId)
    for (const key of HR_DEPENDENT_MODULES) {
      if (states[key] === "enabled") {
        blockers.push({
          code: "HR_EXPENSE_DEPENDENT_MODULE_ENABLED",
          what: `${key} is enabled`,
          howMany: 1,
          link: "/settings/modules",
        })
      }
    }

    return { allowed: blockers.length === 0, blockers }
  }

  return {
    createExpenseCategory,
    getExpenseCategory,
    listExpenseCategories,
    listExpenseCategoryOptions,
    listExpenseLoanOptions,
    listExpenseAdvanceOptions,
    updateExpenseCategory,
    deleteExpenseCategory,
    createExpenseClaim,
    getExpenseClaim,
    listExpenseClaims,
    updateExpenseClaim,
    submitExpenseClaim,
    decideExpenseClaim,
    cancelExpenseClaim,
    reimburseExpenseClaim,
    repostExpenseClaimPosting,
    createExpenseAdvance,
    getExpenseAdvance,
    listExpenseAdvances,
    updateExpenseAdvance,
    submitExpenseAdvance,
    decideExpenseAdvance,
    cancelExpenseAdvance,
    giveExpenseAdvance,
    settleExpenseAdvance,
    recoverExpenseAdvance,
    repostExpenseAdvancePosting,
    markAdvanceRecovered,
    createExpenseLoan,
    getExpenseLoan,
    listExpenseLoans,
    updateExpenseLoan,
    submitExpenseLoan,
    decideExpenseLoan,
    cancelExpenseLoan,
    disburseExpenseLoan,
    repostExpenseLoanPosting,
    listExpenseLoanInstallments,
    markLoanInstallmentPaid,
    getExpenseEmployeeBalance,
    canDisable,
  }
}
