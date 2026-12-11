import { fail, ok, type Result } from "@avuny/utils"
import {
  ONBOARDING_AUDIT_EVENTS,
  OnboardingErrorCode,
  type ApproveFinalSettlementInput,
  type CreateFinalSettlementInput,
  type CreateFinalSettlementLineInput,
  type FinalSettlementDto,
  type FinalSettlementLineDto,
  type FinalSettlementLineKind,
  type FinalSettlementLineOffsetListQuery,
  type FinalSettlementLineOffsetListResponse,
  type FinalSettlementListItemDto,
  type FinalSettlementOffsetListQuery,
  type FinalSettlementOffsetListResponse,
  type FinalSettlementStatus,
  type PostFinalSettlementInput,
  type ReviewFinalSettlementInput,
  type UpdateFinalSettlementLineInput,
} from "@avuny/contracts/onboarding"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import {
  auditSensitiveRead,
  type SensitiveReadSurface,
} from "../hr-security/index.js"
import { ONBOARDING_PERMISSIONS as P } from "./onboarding.permissions.js"
import type { FinalSettlementLinePatch } from "./final-settlement.repository.js"
import {
  toFinalSettlementDto,
  toFinalSettlementLineDto,
  toFinalSettlementListItemDto,
  type SettlementTotals,
} from "./onboarding.mapper.js"
import {
  canApproveSettlement,
  canApproveSettlementActor,
  canDeleteSettlement,
  canEditSettlementLine,
  canReviewSettlement,
  computeSettlementTotals,
  lineSignValid,
} from "./onboarding.rules.js"
import type {
  OnboardingServiceDeps,
  OnboardingScope,
} from "./onboarding.types.js"

type Code = OnboardingErrorCode | RoleErrorCode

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
  error: OnboardingErrorCode.HR_ONBOARDING_MODULE_DISABLED,
  msg: "Onboarding is disabled for this organization",
})

const settlementNotFound = (): Failure => ({
  ok: false as const,
  error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_NOT_FOUND,
  msg: "Final settlement not found",
})

const lineNotFound = (): Failure => ({
  ok: false as const,
  error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_NOT_FOUND,
  msg: "Final settlement line not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/** Resolved scope for settlement rows (D-ONB-10). */
type RowScopeFilter =
  | { kind: "all" }
  | { kind: "employee"; employeeId: string }
  | { kind: "created-by"; userIds: string[] }
  | { kind: "none" }

const ZERO_TOTALS: SettlementTotals = {
  totalEarningsMinor: "0",
  totalRecoveriesMinor: "0",
  netMinor: "0",
  unrecoveredMinor: "0",
}

export function createFinalSettlementService(deps: OnboardingServiceDeps) {
  const settlements = deps.settlements
  const lines = deps.settlementLines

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
    if (states["hr_onboarding"] !== "enabled") return moduleDisabled()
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
   * Amounts masking (H7): without `read_sensitive:hr-final-settlement`
   * all amount fields come back null on BOTH list and detail DTOs,
   * line amounts and line `sourceData` included (D-SEC-5/G1). Every
   * unmasked disclosure first writes a required
   * `hr_final_settlement.sensitive_read` audit entry (D-HR-21,
   * D-SEC-2/3) — one per settlement row on lists, and one per line
   * row on the standalone line list; if that write fails the
   * response is masked instead.
   */
  const includeAmounts = (actorId: string, orgId: string) =>
    can(actorId, P.SETTLEMENT_READ_SENSITIVE, orgId)

  /**
   * D-SEC-2/3 — audit an unmasked amounts disclosure before
   * returning it. False means the required entry failed: rebuild
   * the DTO masked. Callers emit only when amounts are included,
   * after any state-change audit entry. Line disclosures name the
   * settlement as the resource: it is the sensitive record (G1).
   */
  const auditSensitive = (
    orgId: string,
    actorId: string,
    resourceId: string,
    surface: SensitiveReadSurface
  ) =>
    auditSensitiveRead(deps.activityLog, {
      orgId,
      actorId,
      action: ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_SENSITIVE_READ,
      resourceId,
      grant: P.SETTLEMENT_READ_SENSITIVE,
      surface,
    })

  /**
   * Scope filter for list/get (D-EMP-8 pattern). `read_all` bypasses
   * the scope; otherwise own scope means rows whose employeeId is
   * the caller's employee (D-ONB-10) and direct-reports restricts to
   * the resolved user ids (created_by). The live resolver (#464)
   * reads the actor's `hr_scope` grants; no scope grant is "own".
   */
  const resolveRowScope = async (
    actorId: string,
    orgId: string
  ): Promise<RowScopeFilter> => {
    if (await can(actorId, P.SETTLEMENT_READ_ALL, orgId))
      return { kind: "all" }
    const resolved = await deps.scope?.resolve(actorId, orgId)
    const scope: OnboardingScope = resolved?.scope ?? "all"
    if (scope === "all") return { kind: "all" }
    if (scope === "direct-reports") {
      return { kind: "created-by", userIds: resolved?.userIds ?? [] }
    }
    // A present resolver is authoritative: employeeId null means
    // unlinked or an explicit deny of scope_own (#464), so there is
    // no findEmployeeByUserId fallback — that would resurrect the
    // denied actor's own rows. The fallback is only for an absent
    // resolver (unit fakes).
    const employeeId = resolved
      ? resolved.employeeId
      : ((await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ??
        null)
    if (!employeeId) return { kind: "none" }
    return { kind: "employee", employeeId }
  }

  const inScope = (
    filter: RowScopeFilter,
    row: { employeeId: string; createdBy: string }
  ): boolean => {
    switch (filter.kind) {
      case "all":
        return true
      case "employee":
        return row.employeeId === filter.employeeId
      case "created-by":
        return filter.userIds.includes(row.createdBy)
      case "none":
        return false
    }
  }

  /**
   * Employee display names for a page of rows: one port call, no N+1.
   * The DTO carries the name so the web never joins it from a roster
   * page (002 review 7604287714 — the client join rendered
   * "Unknown employee" when the name was not on the options page).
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

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateFinalSettlementInput
  ): Promise<Result<FinalSettlementDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const employee = await deps.employee.findEmployee(orgId, input.employeeId)
    if (!employee) {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }

    // One DRAFT / REVIEWED / APPROVED settlement per employee at a
    // time; a second create is refused. A POSTED settlement does not
    // block a new one.
    const active = await settlements.findActiveByEmployee(orgId, input.employeeId)
    if (active) {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE,
        msg: "This employee already has a live final settlement",
      })
    }

    const row = await settlements.transaction(async (tx) => {
      return settlements.insert(
        orgId,
        {
          employeeId: input.employeeId,
          status: "DRAFT",
          approvalNote: null,
          reviewedBy: null,
          reviewedAt: null,
          approvedBy: null,
          approvedAt: null,
          postedAt: null,
          createdBy: actorId,
        },
        tx
      )
    })

    const showAmounts = await includeAmounts(actorId, orgId)
    const name = await employeeName(orgId, row.employeeId)
    let dto = toFinalSettlementDto(row, [], ZERO_TOTALS, showAmounts, name)
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_CREATED,
      dto.id
    )
    if (
      showAmounts &&
      !(await auditSensitive(orgId, actorId, dto.id, "create"))
    )
      dto = toFinalSettlementDto(row, [], ZERO_TOTALS, false, name)
    return ok({ data: dto, msg: "Final settlement created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<FinalSettlementDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_READ, orgId)))
      return toFailure(forbidden())

    const row = await settlements.findById(orgId, id)
    if (!row) return toFailure(settlementNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, row)) return toFailure(settlementNotFound())
    const settlementLines = await lines.listBySettlement(orgId, id)
    const totals = computeSettlementTotals(settlementLines)
    const showAmounts = await includeAmounts(actorId, orgId)
    const name = await employeeName(orgId, row.employeeId)
    let dto = toFinalSettlementDto(
      row,
      settlementLines,
      totals,
      showAmounts,
      name
    )
    if (
      showAmounts &&
      !(await auditSensitive(orgId, actorId, row.id, "detail"))
    )
      dto = toFinalSettlementDto(row, settlementLines, totals, false, name)
    return ok({ data: dto, msg: "Final settlement retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: FinalSettlementOffsetListQuery
  ): Promise<Result<FinalSettlementOffsetListResponse, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_LIST, orgId)))
      return toFailure(forbidden())

    const filter = await resolveRowScope(actorId, orgId)
    if (filter.kind === "none") {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Final settlements retrieved",
      })
    }
    // An own-scope actor asking for another employee's settlements
    // gets an empty page, never a 403 that leaks whether rows exist.
    if (
      filter.kind === "employee" &&
      query.employeeId &&
      query.employeeId !== filter.employeeId
    ) {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Final settlements retrieved",
      })
    }
    const { rows, total } = await settlements.list(orgId, {
      employeeId:
        filter.kind === "employee" ? filter.employeeId : query.employeeId,
      status: query.status,
      createdBy:
        filter.kind === "created-by" ? filter.userIds : undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const bySettlement = await lines.listBySettlementIds(
      orgId,
      rows.map((r) => r.id)
    )
    const showAmounts = await includeAmounts(actorId, orgId)
    const names = await employeeNames(
      orgId,
      rows.map((r) => r.employeeId)
    )
    const mapItems = (amounts: boolean): FinalSettlementListItemDto[] =>
      rows.map((r) =>
        toFinalSettlementListItemDto(
          r,
          computeSettlementTotals(bySettlement.get(r.id) ?? []),
          amounts,
          names.get(r.employeeId) ?? null
        )
      )
    let items = mapItems(showAmounts)
    if (showAmounts) {
      // One required entry per row whose amounts are shown. The
      // fallback is all-or-nothing: if any entry fails, the whole
      // page is re-mapped masked (entries already written stand).
      for (const r of rows) {
        if (!(await auditSensitive(orgId, actorId, r.id, "list"))) {
          items = mapItems(false)
          break
        }
      }
    }
    return ok({
      data: { items, total, page: query.page, pageSize: query.pageSize },
      msg: "Final settlements retrieved",
    })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await settlements.transaction(async (tx) => {
      const existing = await settlements.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canDeleteSettlement(existing.status as FinalSettlementStatus))
        return "invalid" as const
      await lines.softDeleteBySettlement(orgId, id, tx)
      return settlements.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(settlementNotFound())
    if (row === "invalid") {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE,
        msg: "Only a DRAFT final settlement can be deleted",
      })
    }

    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_DELETED,
      id
    )
    return ok({ data: { id }, msg: "Final settlement deleted" })
  }

  /* ---------------------------------------------------------------- review */

  async function review(
    actorId: string,
    orgId: string,
    id: string,
    _input: ReviewFinalSettlementInput
  ): Promise<Result<FinalSettlementDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_REVIEW, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const reviewed = await settlements.transaction(async (tx) => {
      const existing = await settlements.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canReviewSettlement(existing.status as FinalSettlementStatus))
        return "invalid" as const
      // Review requires the employee to be TERMINATED (the terminate
      // action is separate; R4). A settlement may be prepared while
      // the employee is ACTIVE, but it cannot be reviewed before.
      const employee = await deps.employee.findEmployee(orgId, existing.employeeId)
      if (!employee) return "employee-missing" as const
      if (employee.status !== "TERMINATED") return "not-terminated" as const
      return settlements.update(
        orgId,
        id,
        { status: "REVIEWED", reviewedBy: actorId, reviewedAt: now() },
        tx
      )
    })
    if (reviewed === null) return toFailure(settlementNotFound())
    if (reviewed === "invalid") {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE,
        msg: "Only a DRAFT final settlement can be reviewed",
      })
    }
    if (reviewed === "employee-missing") {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }
    if (reviewed === "not-terminated") {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE,
        msg: "The employee must be terminated before the settlement can be reviewed",
      })
    }

    const settlementLines = await lines.listBySettlement(orgId, id)
    const totals = computeSettlementTotals(settlementLines)
    const showAmounts = await includeAmounts(actorId, orgId)
    const name = await employeeName(orgId, reviewed.employeeId)
    let dto = toFinalSettlementDto(
      reviewed,
      settlementLines,
      totals,
      showAmounts,
      name
    )
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_REVIEWED,
      dto.id
    )
    if (
      showAmounts &&
      !(await auditSensitive(orgId, actorId, dto.id, "review"))
    )
      dto = toFinalSettlementDto(reviewed, settlementLines, totals, false, name)
    return ok({ data: dto, msg: "Final settlement reviewed" })
  }

  /* --------------------------------------------------------------- approve */

  async function approve(
    actorId: string,
    orgId: string,
    id: string,
    input: ApproveFinalSettlementInput
  ): Promise<Result<FinalSettlementDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_APPROVE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const approved = await settlements.transaction(async (tx) => {
      const existing = await settlements.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canApproveSettlement(existing.status as FinalSettlementStatus))
        return "invalid" as const
      // H12: the approver cannot be the settlement creator. R1 has
      // no dedicated SELF_APPROVAL code for settlements, so the
      // refusal is HR_FINAL_SETTLEMENT_FORBIDDEN (403) — flagged as
      // a question for rotation review.
      if (!canApproveSettlementActor(existing.createdBy, actorId))
        return "self-approval" as const
      const settlementLines = await lines.listBySettlement(orgId, id, tx)
      const totals = computeSettlementTotals(settlementLines)
      const note = input.approvalNote ?? existing.approvalNote ?? null
      // R3: approval requires an explicit note whenever an
      // unrecovered balance remains.
      if (BigInt(totals.unrecoveredMinor) > 0n && !note?.trim()) {
        return "note-required" as const
      }
      return settlements.update(
        orgId,
        id,
        {
          status: "APPROVED",
          approvedBy: actorId,
          approvedAt: now(),
          approvalNote: note,
        },
        tx
      )
    })
    if (approved === null) return toFailure(settlementNotFound())
    if (approved === "invalid") {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE,
        msg: "Only a REVIEWED final settlement can be approved",
      })
    }
    if (approved === "self-approval") {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_FORBIDDEN,
        msg: "You cannot approve your own final settlement",
      })
    }
    if (approved === "note-required") {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED,
        msg: "An approval note is required while an unrecovered balance remains",
      })
    }

    const settlementLines = await lines.listBySettlement(orgId, id)
    const totals = computeSettlementTotals(settlementLines)
    const showAmounts = await includeAmounts(actorId, orgId)
    const name = await employeeName(orgId, approved.employeeId)
    let dto = toFinalSettlementDto(
      approved,
      settlementLines,
      totals,
      showAmounts,
      name
    )
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_APPROVED,
      dto.id
    )
    if (
      showAmounts &&
      !(await auditSensitive(orgId, actorId, dto.id, "approve"))
    )
      dto = toFinalSettlementDto(approved, settlementLines, totals, false, name)
    return ok({ data: dto, msg: "Final settlement approved" })
  }

  /* ------------------------------------------------------------------ post */

  async function post(
    actorId: string,
    orgId: string,
    id: string,
    _input: PostFinalSettlementInput
  ): Promise<Result<FinalSettlementDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_POST, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await settlements.findById(orgId, id)
    if (!row) return toFailure(settlementNotFound())

    // D-ONB-2: posting refuses ALWAYS until the accounting owner lands
    // SALARIES_PAYABLE + the final_settlement event (D-HR-11). Never
    // attempt an accounting call; no state change, no audit event.
    // The refusal is unconditional: even a non-APPROVED settlement
    // answers POSTING_UNAVAILABLE, so the missing accounting surface
    // is never mistaken for a state error.
    return fail({
      error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE,
      msg: "Final settlement posting is unavailable until the accounting owner lands SALARIES_PAYABLE and the final_settlement event",
    })
  }

  /* ----------------------------------------------------------------- lines */

  /**
   * Source-exists + recovery-cap validation (D-ONB-1/D-ONB-4).
   * Returns a Failure when the line must be refused, null when it
   * may proceed. Skipped entirely when no sources port is wired
   * (deps.ts wires the real one; the service only depends on the
   * port, so the wiring stage owns that).
   */
  const validateLineSource = async (
    orgId: string,
    input: CreateFinalSettlementLineInput
  ): Promise<Failure | null> => {
    const sources = deps.sources
    if (!sources) return null
    const sourceType = input.sourceType ?? "MANUAL"
    if (sourceType === "MANUAL") return null
    const sourceId = input.sourceId ?? null
    if (!sourceId) {
      return stop(
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND,
        "The cited source does not exist in this organization"
      )
    }
    if (sourceType === "LEAVE_TYPE") {
      const found = await sources.findLeaveType(orgId, sourceId)
      if (!found) {
        return stop(
          OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND,
          "The cited source does not exist in this organization"
        )
      }
      return null
    }
    if (sourceType === "LOAN" || sourceType === "ADVANCE") {
      const found =
        sourceType === "LOAN"
          ? await sources.findLoan(orgId, sourceId)
          : await sources.findAdvance(orgId, sourceId)
      if (!found) {
        return stop(
          OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND,
          "The cited source does not exist in this organization"
        )
      }
      // D-ONB-4: a recovery line may not exceed the outstanding
      // balance of its source. Earnings kinds never reach here
      // (the sign rule already refused a positive recovery).
      if (
        (input.kind === "LOAN_RECOVERY" ||
          input.kind === "ADVANCE_RECOVERY") &&
        BigInt(input.amountMinor) * -1n > BigInt(found.outstandingMinor)
      ) {
        return stop(
          OnboardingErrorCode.HR_FINAL_SETTLEMENT_RECOVERY_EXCEEDS_BALANCE,
          "The recovery exceeds the outstanding balance of its source"
        )
      }
      return null
    }
    return null
  }

  async function createLine(
    actorId: string,
    orgId: string,
    settlementId: string,
    input: CreateFinalSettlementLineInput
  ): Promise<Result<FinalSettlementLineDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const settlement = await settlements.findById(orgId, settlementId)
    if (!settlement) return toFailure(settlementNotFound())
    if (!canEditSettlementLine(settlement.status as FinalSettlementStatus)) {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
        msg: "Lines can only change while the settlement is DRAFT",
      })
    }
    if (!lineSignValid(input.kind, input.amountMinor)) {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
        msg: "The line amount has the wrong sign for its kind",
      })
    }
    const sourceFailure = await validateLineSource(orgId, input)
    if (sourceFailure) return toFailure(sourceFailure)

    const row = await lines.transaction(async (tx) => {
      const maxSortOrder = await lines.findMaxSortOrder(orgId, settlementId, tx)
      const sortOrder =
        input.sortOrder ?? (maxSortOrder === null ? 0 : maxSortOrder + 1)
      // The input `note` and `sourceData` are stored on the line
      // (0109 amendment).
      return lines.insert(
        orgId,
        {
          settlementId,
          kind: input.kind,
          sourceType: input.sourceType ?? "MANUAL",
          sourceId: input.sourceId ?? null,
          sourceData: input.sourceData ?? null,
          label: input.label,
          amountMinor: Number(input.amountMinor),
          balanceHalfUnits: input.balanceHalfUnits ?? null,
          isPayable: input.isPayable ?? true,
          note: input.note ?? null,
          sortOrder,
          createdBy: actorId,
        },
        tx
      )
    })

    const showAmounts = await includeAmounts(actorId, orgId)
    let dto = toFinalSettlementLineDto(row, showAmounts)
    // Lines have no registry resource and no audit event of their own
    // (D-ONB-1): the change is logged as a settlement update.
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_UPDATED,
      settlementId,
      { lineId: dto.id }
    )
    if (
      showAmounts &&
      !(await auditSensitive(orgId, actorId, settlementId, "create"))
    )
      dto = toFinalSettlementLineDto(row, false)
    return ok({ data: dto, msg: "Final settlement line created" })
  }

  async function listLines(
    actorId: string,
    orgId: string,
    settlementId: string,
    query: FinalSettlementLineOffsetListQuery
  ): Promise<Result<FinalSettlementLineOffsetListResponse, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_READ, orgId)))
      return toFailure(forbidden())

    const settlement = await settlements.findById(orgId, settlementId)
    if (!settlement) return toFailure(settlementNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, settlement)) return toFailure(settlementNotFound())
    const { rows, total } = await lines.list(orgId, settlementId, {
      kind: query.kind,
      page: query.page,
      pageSize: query.pageSize,
    })
    const showAmounts = await includeAmounts(actorId, orgId)
    let items = rows.map((row) => toFinalSettlementLineDto(row, showAmounts))
    if (showAmounts) {
      // One required entry per line row, naming the settlement.
      // All-or-nothing fallback, as on the settlement list.
      for (let i = 0; i < rows.length; i++) {
        if (!(await auditSensitive(orgId, actorId, settlementId, "list"))) {
          items = rows.map((r) => toFinalSettlementLineDto(r, false))
          break
        }
      }
    }
    return ok({
      data: {
        items,
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Final settlement lines retrieved",
    })
  }

  async function getLine(
    actorId: string,
    orgId: string,
    settlementId: string,
    lineId: string
  ): Promise<Result<FinalSettlementLineDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_READ, orgId)))
      return toFailure(forbidden())

    const settlement = await settlements.findById(orgId, settlementId)
    if (!settlement) return toFailure(settlementNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, settlement)) return toFailure(settlementNotFound())
    const row = await lines.findById(orgId, settlementId, lineId)
    if (!row) return toFailure(lineNotFound())
    const showAmounts = await includeAmounts(actorId, orgId)
    let dto = toFinalSettlementLineDto(row, showAmounts)
    if (
      showAmounts &&
      !(await auditSensitive(orgId, actorId, settlementId, "detail"))
    )
      dto = toFinalSettlementLineDto(row, false)
    return ok({ data: dto, msg: "Final settlement line retrieved" })
  }

  async function updateLine(
    actorId: string,
    orgId: string,
    settlementId: string,
    lineId: string,
    input: UpdateFinalSettlementLineInput
  ): Promise<Result<FinalSettlementLineDto, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const settlement = await settlements.findById(orgId, settlementId)
    if (!settlement) return toFailure(settlementNotFound())
    if (!canEditSettlementLine(settlement.status as FinalSettlementStatus)) {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
        msg: "Lines can only change while the settlement is DRAFT",
      })
    }

    const patch: FinalSettlementLinePatch = {}
    if (input.label !== undefined) patch.label = input.label
    if (input.amountMinor !== undefined) {
      // The kind never changes on update; re-check the sign rule
      // against the stored kind.
      const existing = await lines.findById(orgId, settlementId, lineId)
      if (!existing) return toFailure(lineNotFound())
      if (
        !lineSignValid(
          existing.kind as FinalSettlementLineKind,
          input.amountMinor
        )
      ) {
        return fail({
          error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
          msg: "The line amount has the wrong sign for its kind",
        })
      }
      patch.amountMinor = Number(input.amountMinor)
    }
    if (input.balanceHalfUnits !== undefined)
      patch.balanceHalfUnits = input.balanceHalfUnits
    if (input.isPayable !== undefined) patch.isPayable = input.isPayable
    if (input.note !== undefined) patch.note = input.note

    const row = await lines.transaction(async (tx) => {
      const existing = await lines.findById(orgId, settlementId, lineId, tx, {
        lock: true,
      })
      if (!existing) return null
      return lines.update(orgId, settlementId, lineId, patch, tx)
    })
    if (!row) return toFailure(lineNotFound())

    const showAmounts = await includeAmounts(actorId, orgId)
    let dto = toFinalSettlementLineDto(row, showAmounts)
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_UPDATED,
      settlementId,
      { lineId: dto.id }
    )
    if (
      showAmounts &&
      !(await auditSensitive(orgId, actorId, settlementId, "update"))
    )
      dto = toFinalSettlementLineDto(row, false)
    return ok({ data: dto, msg: "Final settlement line updated" })
  }

  async function removeLine(
    actorId: string,
    orgId: string,
    settlementId: string,
    lineId: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.SETTLEMENT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const settlement = await settlements.findById(orgId, settlementId)
    if (!settlement) return toFailure(settlementNotFound())
    if (!canEditSettlementLine(settlement.status as FinalSettlementStatus)) {
      return fail({
        error: OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
        msg: "Lines can only change while the settlement is DRAFT",
      })
    }

    const row = await lines.transaction(async (tx) => {
      const existing = await lines.findById(orgId, settlementId, lineId, tx, {
        lock: true,
      })
      if (!existing) return null
      return lines.softDelete(orgId, settlementId, lineId, tx)
    })
    if (!row) return toFailure(lineNotFound())

    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_UPDATED,
      settlementId,
      { lineId }
    )
    return ok({ data: { id: lineId }, msg: "Final settlement line deleted" })
  }

  return {
    create,
    get,
    list,
    remove,
    review,
    approve,
    post,
    createLine,
    listLines,
    getLine,
    updateLine,
    removeLine,
  }
}
