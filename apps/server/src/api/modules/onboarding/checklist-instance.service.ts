import { fail, ok, type Result } from "@avuny/utils"
import {
  ONBOARDING_AUDIT_EVENTS,
  OnboardingErrorCode,
  type AssetHandoverDto,
  type AssetHandoverOffsetListQuery,
  type AssetHandoverOffsetListResponse,
  type ChecklistInstanceDto,
  type ChecklistInstanceItemDto,
  type ChecklistInstanceItemOffsetListQuery,
  type ChecklistInstanceItemOffsetListResponse,
  type ChecklistInstanceOffsetListQuery,
  type ChecklistInstanceOffsetListResponse,
  type CompleteChecklistInstanceItemInput,
  type CompleteAssetHandoverInput,
  type CreateAssetHandoverInput,
  type CreateChecklistInstanceInput,
  type MyChecklistTasksQuery,
  type MyChecklistTasksResponse,
  type ReopenChecklistInstanceItemInput,
  type SkipChecklistInstanceItemInput,
  type ChecklistInstanceItemStatus,
  type ChecklistInstanceStatus,
  type ChecklistTemplateType,
  type UpdateChecklistInstanceInput,
} from "@avuny/contracts/onboarding"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { ONBOARDING_PERMISSIONS as P } from "./onboarding.permissions.js"
import type {
  ChecklistInstancePatch,
  ChecklistInstanceRow,
} from "./checklist-instance.repository.js"
import type { ChecklistInstanceItemPatch } from "./checklist-instance.repository.js"
import {
  toAssetHandoverDto,
  toChecklistInstanceDto,
  toChecklistInstanceItemDto,
  toMyChecklistTaskDto,
  type ChecklistInstanceCounts,
} from "./onboarding.mapper.js"
import {
  addDays,
  canCancelInstance,
  canCompleteInstanceItem,
  canReopenInstanceItem,
  canSkipInstanceItem,
  employeeCanStartInstance,
  isInstanceFinished,
  patchHasStatus,
  todayInTimezone,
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

const instanceNotFound = (): Failure => ({
  ok: false as const,
  error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_NOT_FOUND,
  msg: "Checklist instance not found",
})

const itemNotFound = (): Failure => ({
  ok: false as const,
  error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_NOT_FOUND,
  msg: "Checklist instance item not found",
})

const handoverNotFound = (): Failure => ({
  ok: false as const,
  error: OnboardingErrorCode.HR_ASSET_HANDOVER_NOT_FOUND,
  msg: "Asset handover not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/** Resolved scope for instance/settlement rows (D-ONB-10). */
type RowScopeFilter =
  | { kind: "all" }
  | { kind: "employee"; employeeId: string }
  | { kind: "created-by"; userIds: string[] }
  | { kind: "none" }

export function createChecklistInstanceService(deps: OnboardingServiceDeps) {
  const instances = deps.instances
  const instanceItems = deps.instanceItems
  const handovers = deps.handovers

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

  /** Organisation timezone for business dates (H3); UTC when unknown. */
  const orgTimeZone = async (orgId: string): Promise<string> => {
    const org = await deps.organization.findOrganization(orgId)
    return org?.timeZone ?? "UTC"
  }

  /**
   * Scope filter for list/get (D-EMP-8 pattern). Instances have no
   * `read_all` action in the registry, so the scope resolves
   * directly. Own scope means rows whose employeeId is the caller's
   * employee (D-ONB-10); direct-reports restricts to the resolved
   * user ids (created_by). The live resolver (#464) reads the
   * actor's `hr_scope` grants; no scope grant resolves to "own".
   */
  const resolveRowScope = async (
    actorId: string,
    orgId: string
  ): Promise<RowScopeFilter> => {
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

  /** Render an instance DTO with its derived counts. */
  const toDto = async (
    orgId: string,
    row: ChecklistInstanceRow
  ): Promise<ChecklistInstanceDto> => {
    const counts: ChecklistInstanceCounts =
      await instanceItems.countByInstance(orgId, row.instance.id)
    return toChecklistInstanceDto(
      row.instance,
      row.templateType,
      counts,
      await employeeName(orgId, row.instance.employeeId)
    )
  }

  const loadDto = async (
    orgId: string,
    id: string
  ): Promise<ChecklistInstanceDto | null> => {
    const row = await instances.findByIdWithType(orgId, id)
    if (!row) return null
    return toDto(orgId, row)
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateChecklistInstanceInput
  ): Promise<Result<ChecklistInstanceDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const template = await deps.templates.findById(orgId, input.templateId)
    if (!template) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND,
        msg: "Checklist template not found",
      })
    }
    if (!template.isActive) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE,
        msg: "An inactive template cannot start new instances",
      })
    }

    const employee = await deps.employee.findEmployee(orgId, input.employeeId)
    if (!employee) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }
    if (!employeeCanStartInstance(employee.status)) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE,
        msg: "This employee cannot start a new checklist instance",
      })
    }

    const duplicate = await instances.findOpenByTemplateAndEmployee(
      orgId,
      input.templateId,
      input.employeeId
    )
    if (duplicate) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_DUPLICATE,
        msg: "An open checklist instance already exists for this employee and template",
      })
    }

    // Snapshot the template's items (titles, owner roles, due offsets)
    // into instance items, so later template edits never rewrite a
    // running checklist (schemas-r1).
    const templateItems = await deps.templateItems.listAllByTemplate(
      orgId,
      input.templateId
    )
    const timeZone = await orgTimeZone(orgId)
    const startDate = input.startDate ?? todayInTimezone(timeZone, now())
    const maxOffset = templateItems.reduce(
      (max, item) => Math.max(max, item.dueOffsetDays),
      0
    )
    // dueDate defaults to startDate + largest item due offset.
    const dueDate =
      input.dueDate === undefined
        ? addDays(startDate, maxOffset)
        : input.dueDate
    if (dueDate !== null && dueDate < startDate) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE,
        msg: "Due date cannot be before the start date",
      })
    }

    const inserted = await instances.transaction(async (tx) => {
      const instance = await instances.insert(
        orgId,
        {
          templateId: input.templateId,
          employeeId: input.employeeId,
          status: "NOT_STARTED",
          startDate,
          dueDate,
          notes: null,
          completedAt: null,
          createdBy: actorId,
        },
        tx
      )
      for (const item of templateItems) {
        await instanceItems.insert(
          orgId,
          {
            instanceId: instance.id,
            templateItemId: item.id,
            titleEn: item.titleEn,
            titleAr: item.titleAr,
            ownerRole: item.ownerRole,
            assigneeUserId: null,
            dueDate: addDays(startDate, item.dueOffsetDays),
            sortOrder: item.sortOrder,
            isRequired: item.isRequired,
            status: "PENDING",
            note: null,
            completedBy: null,
            completedAt: null,
            createdBy: actorId,
          },
          tx
        )
      }
      return instance
    })

    const dto = toChecklistInstanceDto(
      inserted,
      template.type as ChecklistTemplateType,
      { total: templateItems.length, completed: 0, skipped: 0 },
      await employeeName(orgId, inserted.employeeId)
    )
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_CREATED,
      dto.id
    )
    return ok({ data: dto, msg: "Checklist instance created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ChecklistInstanceDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_READ, orgId)))
      return toFailure(forbidden())

    const row = await instances.findByIdWithType(orgId, id)
    if (!row) return toFailure(instanceNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, row.instance)) return toFailure(instanceNotFound())
    return ok({ data: await toDto(orgId, row), msg: "Checklist instance retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: ChecklistInstanceOffsetListQuery
  ): Promise<Result<ChecklistInstanceOffsetListResponse, Code>> {
    if (!(await can(actorId, P.INSTANCE_LIST, orgId)))
      return toFailure(forbidden())

    const filter = await resolveRowScope(actorId, orgId)
    if (filter.kind === "none") {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Checklist instances retrieved",
      })
    }
    // An own-scope actor asking for another employee's instances gets
    // an empty page, never a 403 that leaks whether rows exist.
    if (
      filter.kind === "employee" &&
      query.employeeId &&
      query.employeeId !== filter.employeeId
    ) {
      return ok({
        data: { items: [], total: 0, page: query.page, pageSize: query.pageSize },
        msg: "Checklist instances retrieved",
      })
    }
    const { rows, total } = await instances.list(orgId, {
      employeeId:
        filter.kind === "employee" ? filter.employeeId : query.employeeId,
      templateId: query.templateId,
      type: query.type,
      status: query.status,
      createdBy:
        filter.kind === "created-by" ? filter.userIds : undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const ids = rows.map((r) => r.instance.id)
    const counts = await instanceItems.countByInstanceMany(orgId, ids)
    const names = await employeeNames(
      orgId,
      rows.map((r) => r.instance.employeeId)
    )
    return ok({
      data: {
        items: rows.map((r) =>
          toChecklistInstanceDto(
            r.instance,
            r.templateType,
            counts.get(r.instance.id) ?? { total: 0, completed: 0, skipped: 0 },
            names.get(r.instance.employeeId) ?? null
          )
        ),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Checklist instances retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateChecklistInstanceInput,
    rawBody?: unknown
  ): Promise<Result<ChecklistInstanceDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // Status moves only through item completion and the cancel
    // endpoint (schemas-r1). The update route's pre-validation guard
    // answers 409 before the schema refine 422s, and this check is
    // the authoritative one for direct callers.
    if (rawBody !== undefined && patchHasStatus(rawBody)) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE,
        msg: "Checklist instance status can only change through item completion or cancel",
      })
    }

    const existing = await instances.findById(orgId, id)
    if (!existing) return toFailure(instanceNotFound())
    if (
      input.dueDate !== undefined &&
      input.dueDate !== null &&
      input.dueDate < existing.startDate
    ) {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE,
        msg: "Due date cannot be before the start date",
      })
    }

    const patch: ChecklistInstancePatch = {}
    if (input.dueDate !== undefined) patch.dueDate = input.dueDate
    if (input.notes !== undefined) patch.notes = input.notes

    const row = await instances.transaction(async (tx) => {
      const locked = await instances.findById(orgId, id, tx, { lock: true })
      if (!locked) return null
      return instances.update(orgId, id, patch, tx)
    })
    if (!row) return toFailure(instanceNotFound())

    const dto = await loadDto(orgId, id)
    if (!dto) return toFailure(instanceNotFound())
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Checklist instance updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.INSTANCE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await instances.transaction(async (tx) => {
      const existing = await instances.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      await instanceItems.softDeleteByInstance(orgId, id, tx)
      await handovers.softDeleteByInstance(orgId, id, tx)
      return instances.softDelete(orgId, id, tx)
    })
    if (!row) return toFailure(instanceNotFound())

    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_DELETED,
      id
    )
    return ok({ data: { id }, msg: "Checklist instance deleted" })
  }

  /* ---------------------------------------------------------------- cancel */

  async function cancel(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ChecklistInstanceDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await instances.transaction(async (tx) => {
      const existing = await instances.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canCancelInstance(existing.status as ChecklistInstanceStatus)) return "invalid" as const
      return instances.update(orgId, id, { status: "CANCELLED" }, tx)
    })
    if (row === null) return toFailure(instanceNotFound())
    if (row === "invalid") {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE,
        msg: "This checklist instance cannot be cancelled in its current state",
      })
    }

    const dto = await loadDto(orgId, id)
    if (!dto) return toFailure(instanceNotFound())
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_CANCELLED,
      dto.id
    )
    return ok({ data: dto, msg: "Checklist instance cancelled" })
  }

  /* -------------------------------------------------------------- my tasks */

  async function listMyTasks(
    actorId: string,
    orgId: string,
    query: MyChecklistTasksQuery
  ): Promise<Result<MyChecklistTasksResponse, Code>> {
    if (!(await can(actorId, P.INSTANCE_READ, orgId)))
      return toFailure(forbidden())

    // My tasks are inherently own-scoped (D-ONB-10): no read_all
    // bypass, no module gate on the read.
    const resolved = await deps.scope?.resolve(actorId, orgId)
    // A present resolver is authoritative: employeeId null means
    // unlinked or an explicit deny of scope_own (#464), so there is
    // no findEmployeeByUserId fallback — that would resurrect the
    // denied actor's own rows. The fallback is only for an absent
    // resolver (unit fakes).
    const employeeId = resolved
      ? resolved.employeeId
      : ((await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ??
        null)
    const { rows, total } = await instanceItems.listMyTasks(orgId, {
      assigneeUserId: actorId,
      employeeId,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toMyChecklistTaskDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "My checklist tasks retrieved",
    })
  }

  /* ------------------------------------------------------------ items */

  async function listItems(
    actorId: string,
    orgId: string,
    instanceId: string,
    query: ChecklistInstanceItemOffsetListQuery
  ): Promise<Result<ChecklistInstanceItemOffsetListResponse, Code>> {
    if (!(await can(actorId, P.INSTANCE_LIST, orgId)))
      return toFailure(forbidden())

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, instance)) return toFailure(instanceNotFound())
    const { rows, total } = await instanceItems.list(orgId, instanceId, {
      status: query.status,
      assigneeUserId: query.assigneeUserId,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toChecklistInstanceItemDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Checklist instance items retrieved",
    })
  }

  async function getItem(
    actorId: string,
    orgId: string,
    instanceId: string,
    itemId: string
  ): Promise<Result<ChecklistInstanceItemDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_READ, orgId)))
      return toFailure(forbidden())

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, instance)) return toFailure(instanceNotFound())
    const row = await instanceItems.findById(orgId, instanceId, itemId)
    if (!row) return toFailure(itemNotFound())
    return ok({
      data: toChecklistInstanceItemDto(row),
      msg: "Checklist instance item retrieved",
    })
  }

  /**
   * Shared complete/skip core. Completing or skipping the last open
   * item finishes the instance (no PENDING item remains → COMPLETED,
   * completedBy/completedAt set); the first item leaving PENDING moves
   * a NOT_STARTED instance to IN_PROGRESS. The instance status flips
   * are consequences of the item transition, so they carry no audit
   * event of their own — the item event (and the completed event
   * when the instance finishes) are the audit trail.
   */
  const transitionItem = async (
    actorId: string,
    orgId: string,
    instanceId: string,
    itemId: string,
    target: "COMPLETED" | "SKIPPED",
    note: string | null | undefined,
    allowed: (status: string, isRequired: boolean) => boolean,
    event: ActivityLogAction,
    verb: string
  ): Promise<Result<ChecklistInstanceItemDto, Code>> => {
    if (!(await can(actorId, P.INSTANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())
    if (instance.status === "CANCELLED") {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE,
        msg: "This checklist instance is cancelled",
      })
    }

    const timeZone = await orgTimeZone(orgId)
    const finished = await instances.transaction(async (tx) => {
      const item = await instanceItems.findById(orgId, instanceId, itemId, tx, {
        lock: true,
      })
      if (!item) return null
      if (!allowed(item.status, item.isRequired)) return "invalid" as const
      const patch: ChecklistInstanceItemPatch =
        target === "COMPLETED"
          ? {
              status: "COMPLETED",
              completedBy: actorId,
              completedAt: now(),
              note: note ?? null,
            }
          : { status: "SKIPPED", note: note ?? null }
      const updated = await instanceItems.update(
        orgId,
        instanceId,
        itemId,
        patch,
        tx
      )
      if (!updated) return null
      const counts = await instanceItems.countByInstance(orgId, instanceId, tx)
      if (isInstanceFinished(counts)) {
        if (instance.status !== "COMPLETED") {
          await instances.update(
            orgId,
            instanceId,
            {
              status: "COMPLETED",
              completedBy: actorId,
              completedAt: todayInTimezone(timeZone, now()),
            },
            tx
          )
          return { item: updated, instanceFinished: true } as const
        }
      } else if (instance.status === "NOT_STARTED") {
        await instances.update(orgId, instanceId, { status: "IN_PROGRESS" }, tx)
      }
      return { item: updated, instanceFinished: false } as const
    })
    if (finished === null) return toFailure(itemNotFound())
    if (finished === "invalid") {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE,
        msg: `This checklist instance item cannot be ${verb} in its current state`,
      })
    }

    await audit(orgId, actorId, event, instanceId, { itemId })
    if (finished.instanceFinished) {
      await audit(
        orgId,
        actorId,
        ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_COMPLETED,
        instanceId
      )
    }
    return ok({
      data: toChecklistInstanceItemDto(finished.item),
      msg: `Checklist instance item ${verb}`,
    })
  }

  async function completeItem(
    actorId: string,
    orgId: string,
    instanceId: string,
    itemId: string,
    input: CompleteChecklistInstanceItemInput
  ): Promise<Result<ChecklistInstanceItemDto, Code>> {
    return transitionItem(
      actorId,
      orgId,
      instanceId,
      itemId,
      "COMPLETED",
      input.note,
      (status) => canCompleteInstanceItem(status as ChecklistInstanceItemStatus),
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_ITEM_COMPLETED,
      "completed"
    )
  }

  async function skipItem(
    actorId: string,
    orgId: string,
    instanceId: string,
    itemId: string,
    input: SkipChecklistInstanceItemInput
  ): Promise<Result<ChecklistInstanceItemDto, Code>> {
    return transitionItem(
      actorId,
      orgId,
      instanceId,
      itemId,
      "SKIPPED",
      input.note,
      (status, isRequired) =>
        canSkipInstanceItem(status as ChecklistInstanceItemStatus, isRequired),
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_ITEM_SKIPPED,
      "skipped"
    )
  }

  async function reopenItem(
    actorId: string,
    orgId: string,
    instanceId: string,
    itemId: string,
    _input: ReopenChecklistInstanceItemInput
  ): Promise<Result<ChecklistInstanceItemDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())
    if (instance.status === "CANCELLED") {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE,
        msg: "This checklist instance is cancelled",
      })
    }

    const updated = await instances.transaction(async (tx) => {
      const item = await instanceItems.findById(orgId, instanceId, itemId, tx, {
        lock: true,
      })
      if (!item) return null
      if (!canReopenInstanceItem(item.status as ChecklistInstanceItemStatus)) return "invalid" as const
      const reopened = await instanceItems.update(
        orgId,
        instanceId,
        itemId,
        { status: "PENDING", completedBy: null, completedAt: null, note: null },
        tx
      )
      if (!reopened) return null
      // A completed instance with a reopened item goes back to work.
      if (instance.status === "COMPLETED") {
        await instances.update(
          orgId,
          instanceId,
          { status: "IN_PROGRESS", completedBy: null, completedAt: null },
          tx
        )
      }
      return reopened
    })
    if (updated === null) return toFailure(itemNotFound())
    if (updated === "invalid") {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE,
        msg: "This checklist instance item cannot be reopened in its current state",
      })
    }

    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_ITEM_REOPENED,
      instanceId,
      { itemId }
    )
    return ok({
      data: toChecklistInstanceItemDto(updated),
      msg: "Checklist instance item reopened",
    })
  }

  /* ------------------------------------------------------------ handovers */

  async function createHandover(
    actorId: string,
    orgId: string,
    instanceId: string,
    input: CreateAssetHandoverInput
  ): Promise<Result<AssetHandoverDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())

    // assetId is a plain uuid soft reference: the extras module (15)
    // does not exist yet, so the row records the handover against the
    // id the caller supplies (D-ONB-12). The note is stored on the
    // row (0109 amendment).
    const row = await handovers.transaction(async (tx) => {
      return handovers.insert(
        orgId,
        {
          instanceId,
          assetId: input.assetId,
          status: "PENDING",
          handedBy: null,
          handedAt: null,
          note: input.note ?? null,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toAssetHandoverDto(row)
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.ASSET_HANDOVER_CREATED,
      instanceId,
      { handoverId: dto.id }
    )
    return ok({ data: dto, msg: "Asset handover created" })
  }

  async function listHandovers(
    actorId: string,
    orgId: string,
    instanceId: string,
    query: AssetHandoverOffsetListQuery
  ): Promise<Result<AssetHandoverOffsetListResponse, Code>> {
    if (!(await can(actorId, P.INSTANCE_LIST, orgId)))
      return toFailure(forbidden())

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, instance)) return toFailure(instanceNotFound())
    const { rows, total } = await handovers.list(orgId, instanceId, {
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toAssetHandoverDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Asset handovers retrieved",
    })
  }

  async function getHandover(
    actorId: string,
    orgId: string,
    instanceId: string,
    handoverId: string
  ): Promise<Result<AssetHandoverDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_READ, orgId)))
      return toFailure(forbidden())

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())
    const filter = await resolveRowScope(actorId, orgId)
    if (!inScope(filter, instance)) return toFailure(instanceNotFound())
    const row = await handovers.findById(orgId, instanceId, handoverId)
    if (!row) return toFailure(handoverNotFound())
    return ok({ data: toAssetHandoverDto(row), msg: "Asset handover retrieved" })
  }

  async function completeHandover(
    actorId: string,
    orgId: string,
    instanceId: string,
    handoverId: string,
    input: CompleteAssetHandoverInput
  ): Promise<Result<AssetHandoverDto, Code>> {
    if (!(await can(actorId, P.INSTANCE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const instance = await instances.findById(orgId, instanceId)
    if (!instance) return toFailure(instanceNotFound())

    const row = await handovers.transaction(async (tx) => {
      const existing = await handovers.findById(orgId, instanceId, handoverId, tx, {
        lock: true,
      })
      if (!existing) return null
      if (existing.status !== "PENDING") return "invalid" as const
      return handovers.update(
        orgId,
        instanceId,
        handoverId,
        {
          status: "HANDED_OVER",
          handedBy: actorId,
          handedAt: now(),
          note: input.note ?? existing.note,
        },
        tx
      )
    })
    if (row === null) return toFailure(handoverNotFound())
    if (row === "invalid") {
      return fail({
        error: OnboardingErrorCode.HR_ASSET_HANDOVER_INVALID_STATE,
        msg: "This asset handover cannot be completed in its current state",
      })
    }

    const dto = toAssetHandoverDto(row)
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.ASSET_HANDOVER_COMPLETED,
      instanceId,
      { handoverId: dto.id }
    )
    return ok({ data: dto, msg: "Asset handover completed" })
  }

  return {
    create,
    get,
    list,
    update,
    remove,
    cancel,
    listMyTasks,
    listItems,
    getItem,
    completeItem,
    skipItem,
    reopenItem,
    createHandover,
    listHandovers,
    getHandover,
    completeHandover,
  }
}
