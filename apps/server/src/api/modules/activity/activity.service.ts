import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  ACTIVITY_AUDIT_EVENTS,
  ACTIVITY_TYPES,
  ActivityErrorCode,
  ActivityOptionCursorSchema,
  type ActivityDto,
  type ActivityOffsetListQuery,
  type ActivityOffsetListResponse,
  type ActivityOptionsQuery,
  type CancelActivityInput,
  type CompleteActivityInput,
  type CreateActivityInput,
  type DeleteActivityResponse,
  type FollowUpQueueReport,
  type FollowUpQueueReportQuery,
  type UpdateActivityInput,
} from "@avuny/contracts/activity"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import type { CrmActivity } from "@avuny/db"
import { toActivityDto, toActivityListItemDto } from "./activity.mapper.js"
import { ACTIVITY_PERMISSIONS as P } from "./activity.permissions.js"
import type { ActivityPatch } from "./activity.repository.js"
import {
  deriveActivityStatus,
  patchHasImmutableField,
  patchHasStatusField,
} from "./activity.rules.js"
import type { ActivityServiceDeps } from "./activity.types.js"

type Code = ActivityErrorCode | RoleErrorCode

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
  error: ActivityErrorCode.CRM_MODULE_DISABLED,
  msg: "CRM is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND,
  msg: "Activity not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createActivityService(deps: ActivityServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (LP0: no requireModule helper). Permission
   * is checked BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (orgId: string): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["crm"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /* ------------------------------------------------------------------ create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateActivityInput
  ): Promise<Result<ActivityDto, Code>> {
    if (!(await can(actorId, P.CREATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // ACT-R2: exactly one parent. The schema accepts both as optional so
    // the service — not Zod — owns this domain error.
    const hasLead = input.leadId !== undefined && input.leadId !== null
    const hasOpportunity =
      input.opportunityId !== undefined && input.opportunityId !== null
    if (hasLead === hasOpportunity) {
      return toFailure(
        stop(
          ActivityErrorCode.CRM_ACTIVITY_PARENT_REQUIRED,
          "An activity needs exactly one lead or deal"
        )
      )
    }

    // ACT-R2: the parent must exist, not be soft-deleted, and belong to
    // the same organization (checked through the parent port, never by
    // querying the parent tables here).
    let parentOwnerId: string
    if (hasLead) {
      const lead = await deps.leads.findById(orgId, input.leadId as string)
      if (!lead) {
        return toFailure(
          stop(ActivityErrorCode.CRM_LEAD_NOT_FOUND, "Lead not found")
        )
      }
      parentOwnerId = lead.ownerId
    } else {
      const opportunity = await deps.opportunities.findById(
        orgId,
        input.opportunityId as string
      )
      if (!opportunity) {
        return toFailure(
          stop(
            ActivityErrorCode.CRM_OPPORTUNITY_NOT_FOUND,
            "Deal not found"
          )
        )
      }
      parentOwnerId = opportunity.ownerId
    }

    // ACT-R7: a TASK needs a due date (it MAY be in the past).
    if (input.type === "TASK" && !input.dueAt) {
      return toFailure(
        stop(
          ActivityErrorCode.CRM_ACTIVITY_DUE_REQUIRED,
          "A follow-up task needs a due date"
        )
      )
    }

    const now = new Date()
    const isTask = input.type === "TASK"
    // ACT-R8: assignee defaults to the parent record's owner.
    // §3.3: non-TASK types are created COMPLETED; due_at defaults to
    // created_at for them when not supplied.
    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          leadId: hasLead ? (input.leadId as string) : null,
          opportunityId: hasOpportunity ? (input.opportunityId as string) : null,
          type: input.type,
          title: input.title,
          body: input.body ?? null,
          dueAt: input.dueAt
            ? new Date(input.dueAt)
            : isTask
              ? null
              : now,
          completedAt: isTask ? null : now,
          cancelledAt: null,
          outcome: null,
          assigneeId: input.assigneeId ?? parentOwnerId,
          followUpActivityId: null,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toActivityDto(row)
    await audit(orgId, actorId, ACTIVITY_AUDIT_EVENTS.CREATED, dto.id)
    return ok({ data: dto, msg: "Activity created" })
  }

  /* ------------------------------------------------------------------ get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ActivityDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    return ok({ data: toActivityDto(row), msg: "Activity retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: ActivityOffsetListQuery
  ): Promise<Result<ActivityOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    // At most one parent filter (the schema refine rejects both, but the
    // service owns the domain error for direct callers).
    if (query.leadId && query.opportunityId) {
      return toFailure(
        stop(
          ActivityErrorCode.CRM_ACTIVITY_PARENT_REQUIRED,
          "Filter by at most one parent"
        )
      )
    }

    const { rows, total } = await repo.list(orgId, {
      leadId: query.leadId,
      opportunityId: query.opportunityId,
      type: query.type,
      assigneeId: query.assigneeId,
      completed: query.completed,
      overdue: query.overdue,
      dueFrom: query.dueFrom ? new Date(query.dueFrom) : undefined,
      dueTo: query.dueTo ? new Date(query.dueTo) : undefined,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toActivityListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Activities retrieved",
    })
  }

  /* ------------------------------------------------------------------ listOptions */

  async function listOptions(
    actorId: string,
    orgId: string,
    query: ActivityOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const after = decodeCursor(query.cursor, ActivityOptionCursorSchema)
    const rows = await repo.listOptions(orgId, {
      search: query.search,
      after,
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      name: row.sortKey,
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map((r) => ({ id: r.id, name: r.name })),
        nextCursor: page.nextCursor,
      },
      msg: "Activity options retrieved",
    })
  }

  /* ------------------------------------------------------------------ update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateActivityInput,
    raw?: unknown
  ): Promise<Result<ActivityDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // ACT-R4: a status field in the patch is rejected, even though
    // UpdateActivitySchema strips it. The route passes the raw body.
    if (patchHasStatusField(raw ?? input)) {
      return toFailure(
        stop(
          ActivityErrorCode.CRM_INVALID_TRANSITION,
          "Activity status can only change through complete or cancel"
        )
      )
    }
    // ACT-R4: parent and type are immutable after creation.
    if (patchHasImmutableField(raw ?? input)) {
      return toFailure(
        stop(
          ActivityErrorCode.CRM_ACTIVITY_IMMUTABLE_FIELD,
          "The lead, deal, or type of an activity cannot change"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<ActivityDto>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // A COMPLETED / CANCELLED activity is closed; use a new NOTE
        // activity instead of editing it (SPEC §6.2).
        if (deriveActivityStatus(current) !== "OPEN") {
          return stop(
            ActivityErrorCode.CRM_INVALID_TRANSITION,
            "A completed or cancelled activity cannot be updated"
          )
        }

        // ACT-R7: a TASK's due date cannot be cleared.
        if (current.type === "TASK" && input.dueAt === null) {
          return stop(
            ActivityErrorCode.CRM_ACTIVITY_DUE_REQUIRED,
            "A follow-up task needs a due date"
          )
        }

        const patch: ActivityPatch = {}
        if (input.title !== undefined) patch.title = input.title
        if (input.body !== undefined) patch.body = input.body
        if (input.dueAt !== undefined)
          patch.dueAt = input.dueAt === null ? null : new Date(input.dueAt)
        if (input.assigneeId !== undefined) patch.assigneeId = input.assigneeId

        const updated = await repo.update(orgId, id, patch, tx)
        if (!updated) return notFound()
        return { ok: true, value: toActivityDto(updated) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, ACTIVITY_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateActivityInput] !== undefined
      ),
    })
    return ok({ data: outcome.value, msg: "Activity updated" })
  }

  /* ------------------------------------------------------------------ delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteActivityResponse, Code>> {
    if (!(await can(actorId, P.DELETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: string }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // ACT-R10: any OPEN / COMPLETED / CANCELLED activity MAY be
        // soft-deleted.
        const deleted = await repo.softDelete(orgId, id, tx)
        if (!deleted) return notFound()
        return {
          ok: true,
          value: { id, status: deriveActivityStatus(current) },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, ACTIVITY_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Activity deleted" })
  }

  /* ------------------------------------------------------------------ complete */

  async function completeTask(
    actorId: string,
    orgId: string,
    id: string,
    input: CompleteActivityInput
  ): Promise<Result<ActivityDto, Code>> {
    if (!(await can(actorId, P.COMPLETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ dto: ActivityDto; followUpId: string | null }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // ACT-R4 / §6.3: complete is TASK-only and OPEN-only; completing
        // twice is rejected (completion is not idempotent-replay).
        if (current.type !== "TASK") {
          return stop(
            ActivityErrorCode.CRM_INVALID_TRANSITION,
            "Only a task can be completed"
          )
        }
        if (deriveActivityStatus(current) !== "OPEN") {
          return stop(
            ActivityErrorCode.CRM_INVALID_TRANSITION,
            "This activity is already completed or cancelled"
          )
        }

        const now = new Date()
        const completed = await repo.update(
          orgId,
          id,
          {
            completedAt: now,
            outcome: input.outcome ?? current.outcome,
          },
          tx
        )
        if (!completed) return notFound()

        // ACT-D4: exactly one follow-up TASK in the same call. It shares
        // the parent and organization; its assignee defaults to the
        // completing user. ACT-R3: the parent is never touched here.
        let followUpId: string | null = null
        if (input.followUp) {
          const followUp = await repo.insert(
            orgId,
            {
              leadId: current.leadId,
              opportunityId: current.opportunityId,
              type: "TASK",
              title: input.followUp.title,
              body: input.followUp.body ?? null,
              dueAt: new Date(input.followUp.dueAt),
              completedAt: null,
              cancelledAt: null,
              outcome: null,
              assigneeId: input.followUp.assigneeId ?? actorId,
              followUpActivityId: null,
              createdBy: actorId,
            },
            tx
          )
          followUpId = followUp.id
          const linked = await repo.update(
            orgId,
            id,
            { followUpActivityId: followUpId },
            tx
          )
          if (!linked) return notFound()
        }

        const dto = toActivityDto(linkedOr(completed, followUpId))
        return { ok: true, value: { dto, followUpId } }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, ACTIVITY_AUDIT_EVENTS.COMPLETED, id, {
      from: "OPEN",
      to: "COMPLETED",
      ...(outcome.value.followUpId
        ? { followUpActivityId: outcome.value.followUpId }
        : {}),
    })
    return ok({ data: outcome.value.dto, msg: "Activity completed" })
  }

  /* ------------------------------------------------------------------ cancel */

  async function cancelActivity(
    actorId: string,
    orgId: string,
    id: string,
    input: CancelActivityInput
  ): Promise<Result<ActivityDto, Code>> {
    if (!(await can(actorId, P.COMPLETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ dto: ActivityDto; from: string }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // §6.3: cancel is TASK-only and OPEN-only.
        if (current.type !== "TASK") {
          return stop(
            ActivityErrorCode.CRM_INVALID_TRANSITION,
            "Only a task can be cancelled"
          )
        }
        const from = deriveActivityStatus(current)
        if (from !== "OPEN") {
          return stop(
            ActivityErrorCode.CRM_INVALID_TRANSITION,
            "This activity is already completed or cancelled"
          )
        }

        // The reason is stored in `outcome` (§6.3). ACT-R3: the parent is
        // never touched here.
        const updated = await repo.update(
          orgId,
          id,
          {
            cancelledAt: new Date(),
            outcome: input.reason ?? current.outcome,
          },
          tx
        )
        if (!updated) return notFound()
        return { ok: true, value: { dto: toActivityDto(updated), from } }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, ACTIVITY_AUDIT_EVENTS.CANCELLED, id, {
      from: outcome.value.from,
      to: "CANCELLED",
    })
    return ok({ data: outcome.value.dto, msg: "Activity cancelled" })
  }

  /* ------------------------------------------------- follow-up queue report */

  /**
   * Follow-up queue report (SPEC §10, ACT-P5-01): live aggregates, no
   * reporting table. Permission is `list:crm-activity` (SPEC §10: a user
   * who cannot list must not see activity counts). Reads are not
   * module-gated — only writes are — so this works while CRM is disabled.
   * Day boundaries are UTC; the period is an inclusive whole-day window on
   * `created_at` for `completed` and `byType` only (the open queue is
   * current state).
   */
  async function followUpQueueReport(
    actorId: string,
    orgId: string,
    query: FollowUpQueueReportQuery
  ): Promise<Result<FollowUpQueueReport, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const now = new Date()
    const todayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    )
    const weekEnd = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000)
    const from = query.from
      ? new Date(`${query.from}T00:00:00Z`)
      : undefined
    const to = query.to
      ? new Date(
          new Date(`${query.to}T00:00:00Z`).getTime() + 24 * 60 * 60 * 1000
        )
      : undefined

    const counts = await repo.followUpQueueReport(orgId, {
      from,
      to,
      assigneeId: query.assigneeId,
      todayStart,
      weekEnd,
    })
    // Deterministic shape: every type appears, in contract order, even at 0.
    const byType = ACTIVITY_TYPES.map((type) => ({
      type,
      count: counts.byType.find((row) => row.type === type)?.count ?? 0,
    }))

    return ok({
      data: {
        from: query.from ?? null,
        to: query.to ?? null,
        open: counts.open,
        completed: counts.completed,
        byType,
      },
      msg: "Follow-up queue report",
    })
  }

  return {
    create,
    get,
    list,
    listOptions,
    update,
    delete: remove,
    completeTask,
    cancelActivity,
    followUpQueueReport,
  }
}

/** The completed row with its follow-up link applied (the repo update already returned it — this keeps the DTO build explicit). */
function linkedOr(row: CrmActivity, followUpId: string | null): CrmActivity {
  return followUpId ? { ...row, followUpActivityId: followUpId } : row
}
