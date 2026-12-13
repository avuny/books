import { fail, ok, type Result } from "@avuny/utils"
import {
  ONBOARDING_AUDIT_EVENTS,
  OnboardingErrorCode,
  type ChecklistTemplateDto,
  type ChecklistTemplateItemDto,
  type ChecklistTemplateItemOffsetListQuery,
  type ChecklistTemplateItemOffsetListResponse,
  type ChecklistTemplateOffsetListQuery,
  type ChecklistTemplateOffsetListResponse,
  type CreateChecklistTemplateInput,
  type CreateChecklistTemplateItemInput,
  type UpdateChecklistTemplateInput,
  type UpdateChecklistTemplateItemInput,
} from "@avuny/contracts/onboarding"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { ONBOARDING_PERMISSIONS as P } from "./onboarding.permissions.js"
import type { ChecklistTemplatePatch } from "./checklist-template.repository.js"
import type { ChecklistTemplateItemPatch } from "./checklist-template.repository.js"
import {
  toChecklistTemplateDto,
  toChecklistTemplateItemDto,
} from "./onboarding.mapper.js"
import type { OnboardingServiceDeps } from "./onboarding.types.js"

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

const templateNotFound = (): Failure => ({
  ok: false as const,
  error: OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND,
  msg: "Checklist template not found",
})

const itemNotFound = (): Failure => ({
  ok: false as const,
  error: OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND,
  msg: "Checklist template item not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createChecklistTemplateService(deps: OnboardingServiceDeps) {
  const templates = deps.templates
  const items = deps.templateItems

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

  /**
   * Scope filter for list/get (D-EMP-8 pattern). Templates have no
   * `read_all` action in the registry, so the scope resolves
   * directly: "all" needs no filter; "own"/"direct-reports"
   * restrict to the resolved user ids. The live resolver (#464)
   * reads the actor's `hr_scope` grants; no scope grant resolves
   * to "own".
   */
  const scopeFilter = async (
    actorId: string,
    orgId: string
  ): Promise<string[] | undefined> => {
    const resolved = await deps.scope.resolve(actorId, orgId)
    if (resolved.scope === "all") return undefined
    return resolved.userIds
  }

  const inScope = async (
    actorId: string,
    orgId: string,
    createdBy: string
  ): Promise<boolean> => {
    const filter = await scopeFilter(actorId, orgId)
    if (!filter) return true
    return filter.includes(createdBy)
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateChecklistTemplateInput
  ): Promise<Result<ChecklistTemplateDto, Code>> {
    if (!(await can(actorId, P.TEMPLATE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await templates.transaction(async (tx) => {
      return templates.insert(
        orgId,
        {
          type: input.type,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          descriptionEn: input.descriptionEn ?? null,
          descriptionAr: input.descriptionAr ?? null,
          isActive: input.isActive ?? true,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toChecklistTemplateDto(row, 0)
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_TEMPLATE_CREATED,
      dto.id
    )
    return ok({ data: dto, msg: "Checklist template created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ChecklistTemplateDto, Code>> {
    if (!(await can(actorId, P.TEMPLATE_READ, orgId)))
      return toFailure(forbidden())

    const row = await templates.findById(orgId, id)
    if (!row) return toFailure(templateNotFound())
    if (!(await inScope(actorId, orgId, row.createdBy)))
      return toFailure(templateNotFound())
    const itemCount = await items.countByTemplate(orgId, id)
    return ok({
      data: toChecklistTemplateDto(row, itemCount),
      msg: "Checklist template retrieved",
    })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: ChecklistTemplateOffsetListQuery
  ): Promise<Result<ChecklistTemplateOffsetListResponse, Code>> {
    if (!(await can(actorId, P.TEMPLATE_LIST, orgId)))
      return toFailure(forbidden())

    const createdBy = await scopeFilter(actorId, orgId)
    const { rows, total } = await templates.list(orgId, {
      type: query.type,
      isActive: query.isActive,
      search: query.search || undefined,
      createdBy,
      page: query.page,
      pageSize: query.pageSize,
    })
    const counts = await items.countByTemplateMany(
      orgId,
      rows.map((r) => r.id)
    )
    return ok({
      data: {
        items: rows.map((r) => toChecklistTemplateDto(r, counts.get(r.id) ?? 0)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Checklist templates retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateChecklistTemplateInput
  ): Promise<Result<ChecklistTemplateDto, Code>> {
    if (!(await can(actorId, P.TEMPLATE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // The template `type` never changes after creation (schemas-r1).
    const patch: ChecklistTemplatePatch = {}
    if (input.nameEn !== undefined) patch.nameEn = input.nameEn
    if (input.nameAr !== undefined) patch.nameAr = input.nameAr
    if (input.descriptionEn !== undefined)
      patch.descriptionEn = input.descriptionEn
    if (input.descriptionAr !== undefined)
      patch.descriptionAr = input.descriptionAr
    if (input.isActive !== undefined) patch.isActive = input.isActive

    const row = await templates.transaction(async (tx) => {
      const existing = await templates.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      return templates.update(orgId, id, patch, tx)
    })
    if (!row) return toFailure(templateNotFound())

    const itemCount = await items.countByTemplate(orgId, id)
    const dto = toChecklistTemplateDto(row, itemCount)
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_TEMPLATE_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Checklist template updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.TEMPLATE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await templates.transaction(async (tx) => {
      const existing = await templates.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      const instanceCount = await deps.instances.countInstances(orgId, id, tx)
      if (instanceCount > 0) return "has-instances" as const
      await items.softDeleteByTemplate(orgId, id, tx)
      return templates.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(templateNotFound())
    if (row === "has-instances") {
      return fail({
        error: OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_REFERENCED,
        msg: "Checklist template has instances and cannot be deleted",
      })
    }

    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_TEMPLATE_DELETED,
      id
    )
    return ok({ data: { id }, msg: "Checklist template deleted" })
  }

  /* ------------------------------------------------------------ items */

  async function createItem(
    actorId: string,
    orgId: string,
    templateId: string,
    input: CreateChecklistTemplateItemInput
  ): Promise<Result<ChecklistTemplateItemDto, Code>> {
    if (!(await can(actorId, P.TEMPLATE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const template = await templates.findById(orgId, templateId)
    if (!template) return toFailure(templateNotFound())

    const row = await items.transaction(async (tx) => {
      // The service appends at the end when sortOrder is omitted
      // (schemas-r1).
      const maxSortOrder = await items.findMaxSortOrder(
        orgId,
        templateId,
        tx
      )
      const sortOrder =
        input.sortOrder ?? (maxSortOrder === null ? 0 : maxSortOrder + 1)
      return items.insert(
        orgId,
        {
          templateId,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          ownerRole: input.ownerRole,
          dueOffsetDays: input.dueOffsetDays,
          sortOrder,
          isRequired: input.isRequired ?? true,
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toChecklistTemplateItemDto(row)
    // Template items have no registry resource and no audit event of
    // their own (D-ONB-8): the change is logged as a template update.
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_TEMPLATE_UPDATED,
      templateId,
      { itemId: dto.id }
    )
    return ok({ data: dto, msg: "Checklist template item created" })
  }

  async function getItem(
    actorId: string,
    orgId: string,
    templateId: string,
    itemId: string
  ): Promise<Result<ChecklistTemplateItemDto, Code>> {
    if (!(await can(actorId, P.TEMPLATE_READ, orgId)))
      return toFailure(forbidden())

    const template = await templates.findById(orgId, templateId)
    if (!template) return toFailure(templateNotFound())
    if (!(await inScope(actorId, orgId, template.createdBy)))
      return toFailure(templateNotFound())
    const row = await items.findById(orgId, templateId, itemId)
    if (!row) return toFailure(itemNotFound())
    return ok({
      data: toChecklistTemplateItemDto(row),
      msg: "Checklist template item retrieved",
    })
  }

  async function listItems(
    actorId: string,
    orgId: string,
    templateId: string,
    query: ChecklistTemplateItemOffsetListQuery
  ): Promise<Result<ChecklistTemplateItemOffsetListResponse, Code>> {
    if (!(await can(actorId, P.TEMPLATE_LIST, orgId)))
      return toFailure(forbidden())

    const template = await templates.findById(orgId, templateId)
    if (!template) return toFailure(templateNotFound())
    if (!(await inScope(actorId, orgId, template.createdBy)))
      return toFailure(templateNotFound())
    const { rows, total } = await items.list(orgId, templateId, {
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toChecklistTemplateItemDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Checklist template items retrieved",
    })
  }

  async function updateItem(
    actorId: string,
    orgId: string,
    templateId: string,
    itemId: string,
    input: UpdateChecklistTemplateItemInput
  ): Promise<Result<ChecklistTemplateItemDto, Code>> {
    if (!(await can(actorId, P.TEMPLATE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const template = await templates.findById(orgId, templateId)
    if (!template) return toFailure(templateNotFound())

    const patch: ChecklistTemplateItemPatch = {}
    if (input.titleEn !== undefined) patch.titleEn = input.titleEn
    if (input.titleAr !== undefined) patch.titleAr = input.titleAr
    if (input.ownerRole !== undefined) patch.ownerRole = input.ownerRole
    if (input.dueOffsetDays !== undefined)
      patch.dueOffsetDays = input.dueOffsetDays
    if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder
    if (input.isRequired !== undefined) patch.isRequired = input.isRequired

    const row = await items.transaction(async (tx) => {
      const existing = await items.findById(orgId, templateId, itemId, tx, {
        lock: true,
      })
      if (!existing) return null
      return items.update(orgId, templateId, itemId, patch, tx)
    })
    if (!row) return toFailure(itemNotFound())

    const dto = toChecklistTemplateItemDto(row)
    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_TEMPLATE_UPDATED,
      templateId,
      { itemId: dto.id }
    )
    return ok({ data: dto, msg: "Checklist template item updated" })
  }

  async function removeItem(
    actorId: string,
    orgId: string,
    templateId: string,
    itemId: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.TEMPLATE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const template = await templates.findById(orgId, templateId)
    if (!template) return toFailure(templateNotFound())

    const row = await items.transaction(async (tx) => {
      const existing = await items.findById(orgId, templateId, itemId, tx, {
        lock: true,
      })
      if (!existing) return null
      return items.softDelete(orgId, templateId, itemId, tx)
    })
    if (!row) return toFailure(itemNotFound())

    await audit(
      orgId,
      actorId,
      ONBOARDING_AUDIT_EVENTS.CHECKLIST_TEMPLATE_UPDATED,
      templateId,
      { itemId }
    )
    return ok({ data: { id: itemId }, msg: "Checklist template item deleted" })
  }

  return {
    create,
    get,
    list,
    update,
    remove,
    createItem,
    getItem,
    listItems,
    updateItem,
    removeItem,
  }
}
