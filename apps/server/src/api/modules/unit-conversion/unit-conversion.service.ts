import {
  UNIT_CONVERSION_AUDIT_EVENTS,
  type CreateUnitConversionInput,
  type PermissionKey,
  type UnitConversionDto,
  type UnitConversionLookupQuery,
  type UnitConversionLookupResponse,
  type UnitConversionOffsetListQuery,
  type UnitConversionOffsetListResponse,
  type UpdateUnitConversionInput,
} from "@avuny/contracts"
import { fail, ok, type Result } from "@avuny/utils"
import { createFailureKit } from "../shared/service-helpers.js"
import {
  UnitConversionErrorCode,
  type UnitConversionErrorCode as Code,
} from "./unit-conversion.errors.js"
import { toConversionDto } from "./unit-conversion.mapper.js"
import { unitConversionRules } from "./unit-conversion.rules.js"
import { DummyPermissionChecker, DummyUnitConversionActivityLog } from "./testing.js"
import type { UnitConversionServiceDeps } from "./unit-conversion.types.js"

export { DummyPermissionChecker, DummyUnitConversionActivityLog }

const Err = UnitConversionErrorCode
const { failWith } = createFailureKit<Code>()

const MSG = {
  notFound: "Unit conversion not found",
  forbidden: "You do not have access to this unit conversion",
  duplicate: "A conversion between these two units already exists",
} as const

export function createUnitConversionService(deps: UnitConversionServiceDeps) {
  const repo = deps.repository
  const permissions = deps.permissions ?? new DummyPermissionChecker()
  const activityLog = deps.activityLog ?? new DummyUnitConversionActivityLog()
  const rules = deps.rules ?? unitConversionRules

  const can = (
    actorId: string,
    action: PermissionKey | readonly [PermissionKey, ...PermissionKey[]],
    orgId: string
  ) => permissions.check({ userId: actorId }, action, { orgId })

  const forbidden = () => fail({ error: Err.UNIT_CONVERSION_FORBIDDEN, msg: MSG.forbidden })
  const notFound = () => fail({ error: Err.UNIT_CONVERSION_NOT_FOUND, msg: MSG.notFound })

  return {
    async list(
      orgId: string,
      query: UnitConversionOffsetListQuery,
      actorId?: string
    ): Promise<Result<UnitConversionOffsetListResponse, Code>> {
      if (actorId && !(await can(actorId, "read:unit-conversion", orgId))) return forbidden()
      const { rows, total } = await repo.list(orgId, {
        search: query.search || undefined,
        unitId: query.unitId,
        isActive: query.isActive,
        page: query.page,
        pageSize: query.pageSize,
      })
      return ok({
        data: {
          items: rows.map(toConversionDto),
          page: query.page,
          pageSize: query.pageSize,
          total,
        },
        msg: "Unit conversions retrieved successfully",
      })
    },

    async get(
      orgId: string,
      id: string,
      actorId?: string
    ): Promise<Result<UnitConversionDto, Code>> {
      if (actorId && !(await can(actorId, "read:unit-conversion", orgId))) return forbidden()
      const record = await repo.find(orgId, id)
      if (!record) return notFound()
      return ok({ data: toConversionDto(record), msg: "Unit conversion retrieved" })
    },

    /**
     * Direct lookup only: the active rule for (from, to), or the inverse of the active rule for
     * (to, from). No chaining. `factor` is null when no direct rule exists.
     */
    async lookup(
      orgId: string,
      query: UnitConversionLookupQuery,
      actorId?: string
    ): Promise<Result<UnitConversionLookupResponse, Code>> {
      if (actorId && !(await can(actorId, "read:unit-conversion", orgId))) return forbidden()
      const stored = await repo.findPair(orgId, query.fromUnitId, query.toUnitId)
      const hit = rules.lookupFactor(
        stored.map((r) => ({
          fromUnitId: r.fromUnitId,
          toUnitId: r.toUnitId,
          factor: r.factor,
          isActive: r.isActive,
        })),
        query.fromUnitId,
        query.toUnitId
      )
      return ok({
        data: {
          fromUnitId: query.fromUnitId,
          toUnitId: query.toUnitId,
          factor: hit?.factor ?? null,
          inverse: hit?.inverse ?? false,
        },
        msg: "Unit conversion looked up",
      })
    },

    async create(
      actorId: string,
      orgId: string,
      input: CreateUnitConversionInput
    ): Promise<Result<UnitConversionDto, Code>> {
      if (!(await can(actorId, "create:unit-conversion", orgId))) return forbidden()

      const found = await repo.findUnitsByIds([input.fromUnitId, input.toUnitId])
      const units = rules.checkConversionUnits(input.fromUnitId, input.toUnitId, found)
      if (!units.ok) return failWith(units.violation)
      const factor = rules.checkFactor(input.factor)
      if (!factor.ok) return failWith(factor.violation)

      return repo.transaction(async (tx) => {
        // One row covers both directions, so the reverse pair counts as a duplicate too.
        const existing = await repo.findPair(orgId, input.fromUnitId, input.toUnitId, tx)
        if (existing.length > 0) return fail({ error: Err.UNIT_CONVERSION_DUPLICATE, msg: MSG.duplicate })

        const inserted = await repo.insert(
          {
            orgId,
            fromUnitId: input.fromUnitId,
            toUnitId: input.toUnitId,
            factor: factor.value,
            isActive: input.isActive,
          },
          tx
        )
        if (!inserted.ok) return fail({ error: Err.UNIT_CONVERSION_DUPLICATE, msg: MSG.duplicate })

        const record = await repo.find(orgId, inserted.row.id, tx)
        if (!record) return notFound()
        await activityLog.log({
          action: UNIT_CONVERSION_AUDIT_EVENTS.CONVERSION_CREATED,
          actorId,
          orgId,
          resourceId: inserted.row.id,
          metadata: {
            from: record.fromUnit.symbol,
            to: record.toUnit.symbol,
            factor: factor.value,
          },
        })
        return ok({ data: toConversionDto(record), msg: "Unit conversion created" })
      })
    },

    /** Only the factor and the active flag change; history is never rewritten. */
    async update(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdateUnitConversionInput
    ): Promise<Result<UnitConversionDto, Code>> {
      if (!(await can(actorId, "update:unit-conversion", orgId))) return forbidden()

      let factor: string | undefined
      if (input.factor !== undefined) {
        const checked = rules.checkFactor(input.factor)
        if (!checked.ok) return failWith(checked.violation)
        factor = checked.value
      }

      return repo.transaction(async (tx) => {
        const before = await repo.find(orgId, id, tx)
        if (!before) return notFound()
        await repo.update(orgId, id, { factor, isActive: input.isActive }, tx)
        const after = await repo.find(orgId, id, tx)
        if (!after) return notFound()
        await activityLog.log({
          action: UNIT_CONVERSION_AUDIT_EVENTS.CONVERSION_UPDATED,
          actorId,
          orgId,
          resourceId: id,
          metadata: {
            from: after.fromUnit.symbol,
            to: after.toUnit.symbol,
            factor: rules.normalizeDecimal(after.conversion.factor),
            previousFactor: rules.normalizeDecimal(before.conversion.factor),
            isActive: after.conversion.isActive,
          },
        })
        return ok({ data: toConversionDto(after), msg: "Unit conversion updated" })
      })
    },

    async delete(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, "delete:unit-conversion", orgId))) return forbidden()
      return repo.transaction(async (tx) => {
        const record = await repo.find(orgId, id, tx)
        if (!record) return notFound()
        await repo.delete(orgId, id, tx)
        await activityLog.log({
          action: UNIT_CONVERSION_AUDIT_EVENTS.CONVERSION_DELETED,
          actorId,
          orgId,
          resourceId: id,
          metadata: { from: record.fromUnit.symbol, to: record.toUnit.symbol },
        })
        return ok({ data: { id }, msg: "Unit conversion deleted" })
      })
    },
  }
}
