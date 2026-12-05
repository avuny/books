import {
  ASSEMBLY_COST_TYPE_AUDIT_EVENTS,
  AssemblyCostTypeErrorCode as Err,
  DEFAULT_ASSEMBLY_COST_TYPES,
  RoleErrorCode,
  assemblyCostTypeTranslationsEn,
  type ActivityLogAction,
  type AssemblyCostTypeDto,
  type AssemblyCostTypeListQuery,
  type AssemblyCostTypeListResponse,
  type CreateAssemblyCostTypeInput,
  type UpdateAssemblyCostTypeInput,
} from "@avuny/contracts"
import { fail, ok, type Result } from "@avuny/utils"
import { toAssemblyCostTypeDto } from "./assembly-cost-type.mapper.js"
import { ASSEMBLY_COST_TYPE_PERMISSIONS as P } from "./assembly-cost-type.permissions.js"
import type { AssemblyCostTypeServiceDeps, Code } from "./assembly-cost-type.types.js"

const message = (code: Err) => assemblyCostTypeTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

const toMinor = (rate: string | null | undefined): number | null | undefined =>
  rate === undefined ? undefined : rate === null ? null : Number(rate)

export function createAssemblyCostTypeService(deps: AssemblyCostTypeServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  /** SPEC R5: the absorbed cost posts to this account, so it must be an active, postable expense account. */
  const isValidExpenseAccount = async (orgId: string, accountId: string): Promise<boolean> => {
    const account = await repo.findExpenseAccount(orgId, accountId)
    return !!account && account.type === "EXPENSE" && account.isActive && account.allowPosting
  }

  const audit = (orgId: string, actorId: string, action: string, resourceId: string) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId })

  /** Lazy, idempotent seed of the default cost types for one organization. */
  const ensureDefaultCostTypes = async (orgId: string) => {
    if ((await repo.countDefaults(orgId)) >= DEFAULT_ASSEMBLY_COST_TYPES.length) return
    await repo.insertDefaults(
      orgId,
      DEFAULT_ASSEMBLY_COST_TYPES.map((t) => ({
        code: t.code,
        name: t.name,
        kind: t.kind,
        unitLabel: t.unitLabel,
        isActive: true,
      }))
    )
  }

  return {
    ensureDefaultCostTypes,

    async list(
      actorId: string,
      orgId: string,
      query: AssemblyCostTypeListQuery
    ): Promise<Result<AssemblyCostTypeListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      await ensureDefaultCostTypes(orgId)
      const rows = await repo.list(orgId, {
        includeInactive: query.includeInactive ?? false,
        kind: query.kind,
        search: query.search,
      })
      return ok({ data: { items: rows.map(toAssemblyCostTypeDto) } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<AssemblyCostTypeDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const row = await repo.findById(orgId, id)
      if (!row) return failWith(Err.ASSEMBLY_COST_TYPE_NOT_FOUND)
      return ok({ data: toAssemblyCostTypeDto(row) })
    },

    async create(
      actorId: string,
      orgId: string,
      input: CreateAssemblyCostTypeInput
    ): Promise<Result<AssemblyCostTypeDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      await ensureDefaultCostTypes(orgId)
      if (await repo.findByName(orgId, input.name)) return failWith(Err.ASSEMBLY_COST_TYPE_NAME_TAKEN)
      if (input.expenseAccountId && !(await isValidExpenseAccount(orgId, input.expenseAccountId))) {
        return failWith(Err.ASSEMBLY_COST_TYPE_EXPENSE_ACCOUNT_INVALID)
      }

      const inserted = await repo.insert(orgId, {
        code: null,
        name: input.name,
        kind: input.kind,
        defaultRateMinor: toMinor(input.defaultRateMinor) ?? null,
        unitLabel: input.unitLabel ?? null,
        notes: input.notes ?? null,
        expenseAccountId: input.expenseAccountId ?? null,
        isActive: true,
        createdBy: actorId,
      })
      if (!inserted.ok) return failWith(Err.ASSEMBLY_COST_TYPE_NAME_TAKEN)

      await audit(orgId, actorId, ASSEMBLY_COST_TYPE_AUDIT_EVENTS.CREATED, inserted.row.id)
      return ok({ data: toAssemblyCostTypeDto(inserted.row) })
    },

    async update(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdateAssemblyCostTypeInput
    ): Promise<Result<AssemblyCostTypeDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const existing = await repo.findById(orgId, id)
      if (!existing) return failWith(Err.ASSEMBLY_COST_TYPE_NOT_FOUND)

      if (input.name && (await repo.findByName(orgId, input.name, id))) {
        return failWith(Err.ASSEMBLY_COST_TYPE_NAME_TAKEN)
      }
      // null clears the account; undefined leaves it alone.
      if (input.expenseAccountId && !(await isValidExpenseAccount(orgId, input.expenseAccountId))) {
        return failWith(Err.ASSEMBLY_COST_TYPE_EXPENSE_ACCOUNT_INVALID)
      }

      const row = await repo.update(orgId, id, {
        name: input.name,
        kind: input.kind,
        defaultRateMinor: toMinor(input.defaultRateMinor),
        unitLabel: input.unitLabel,
        notes: input.notes,
        expenseAccountId: input.expenseAccountId,
        isActive: input.isActive,
      })
      if (!row) return failWith(Err.ASSEMBLY_COST_TYPE_NOT_FOUND)
      await audit(orgId, actorId, ASSEMBLY_COST_TYPE_AUDIT_EVENTS.UPDATED, id)
      return ok({ data: toAssemblyCostTypeDto(row) })
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const existing = await repo.findById(orgId, id)
      if (!existing) return failWith(Err.ASSEMBLY_COST_TYPE_NOT_FOUND)
      // Seeded defaults (they carry a code) are never deleted; rename or deactivate them instead.
      // ASSEMBLY_COST_TYPE_IN_USE applies once bills of materials reference a type.
      if (existing.code !== null) return failWith(Err.ASSEMBLY_COST_TYPE_DEFAULT_PROTECTED)

      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, ASSEMBLY_COST_TYPE_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },
  }
}

export type AssemblyCostTypeService = ReturnType<typeof createAssemblyCostTypeService>
