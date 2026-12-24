import {
  TranslationErrorCode,
  type TranslationErrorCode as UnitTranslationCode,
} from "@avuny/contracts/translations"
import {
  UNIT_AUDIT_EVENTS,
  UNIT_NAME_MAX_LENGTH,
  unitOptionCursorSchema,
  type CreateUnitInput,
  type OptionListResponse,
  type PermissionKey,
  type UnitDto,
  type UnitOffsetListQuery,
  type UnitOffsetListResponse,
  type UnitOptionListQuery,
  type UpdateUnitInput,
} from "@avuny/contracts"
import {
  planTranslationMerge,
  validateTranslationWrite,
} from "@avuny/contracts/translations"
import { locales } from "@avuny/i18n"
import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import { createFailureKit } from "../shared/service-helpers.js"
import { UnitErrorCode, type UnitErrorCode as Code } from "./unit.errors.js"
import { toUnitDto } from "./unit.mapper.js"
import { unitRules } from "./unit.rules.js"
import { DummyPermissionChecker, DummyUnitActivityLog } from "./testing.js"
import type { UnitServiceDeps } from "./unit.types.js"

export { DummyPermissionChecker, DummyUnitActivityLog }

const Err = UnitErrorCode
const { failWith } = createFailureKit<Code>()

/**
 * The write paths can refuse a bad translation map with the shared codes (#2071),
 * so their failure type is wider than the read paths'. Keeping the two apart means
 * a read route's error map stays the unit vocabulary it already documents.
 */
type WriteCode = Code | UnitTranslationCode

/**
 * Unit name write plan (#2071 dual-write). `name` is the canonical base and the
 * map carries the other locales; the legacy `name_ar` column stays written and
 * read until the drop slice.
 *
 * - A supplied map is validated by the shared helper (enabled locales from
 *   `@avuny/i18n`, the unit name's own limit); `en` inside the map means the base.
 * - A legacy `nameAr` and the map's `ar` must agree when both are sent: a
 *   conflict is refused rather than one silently winning.
 * - Whichever surface carries the Arabic name, both stores get it.
 */
type UnitNameWrite =
  | {
      ok: true
      name?: string
      nameAr?: string | null
      /** Merge patch for the map; empty when no locale changes. */
      translations: Record<string, string>
    }
  | { ok: false; error: Code | UnitTranslationCode; msg: string }

function planUnitNameWrite(input: {
  name?: string
  nameAr?: string | null
  nameTranslations?: Record<string, string>
}): UnitNameWrite {
  let base = input.name
  let translations: Record<string, string> = {}

  if (input.nameTranslations !== undefined) {
    const validated = validateTranslationWrite(input.nameTranslations, {
      enabledLocales: locales,
      maxLength: UNIT_NAME_MAX_LENGTH,
    })
    if (!validated.ok) {
      const issue = validated.issues[0]
      return {
        ok: false,
        error: issue?.code ?? TranslationErrorCode.TRANSLATION_MAP_INVALID,
        msg: issue?.message ?? "The name translations are not valid",
      }
    }
    const plan = planTranslationMerge(validated)
    if (plan.base !== undefined && base !== undefined && plan.base !== base) {
      return {
        ok: false,
        error: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        msg: "name and nameTranslations.en disagree on the unit name",
      }
    }
    base = plan.base ?? base
    translations = { ...plan.patch }
  }

  if (
    typeof input.nameAr === "string" &&
    translations.ar !== undefined &&
    input.nameAr !== translations.ar
  ) {
    return {
      ok: false,
      error: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
      msg: "nameAr and nameTranslations.ar disagree on the Arabic name",
    }
  }
  // A null `nameAr` clears the legacy column and carries nothing into the map:
  // an empty value is not a locale entry.
  const nameAr =
    translations.ar ?? (input.nameAr === null ? null : input.nameAr ?? undefined)
  if (typeof nameAr === "string" && nameAr.length > 0) {
    translations = { ...translations, ar: nameAr }
  }

  return { ok: true, name: base, nameAr, translations }
}

const MSG = {
  unitNotFound: "Unit not found",
  forbidden: "You do not have access to this unit",
  systemImmutable: "System units cannot be modified or deleted",
} as const

export function createUnitService(deps: UnitServiceDeps) {
  const repo = deps.repository
  const permissions = deps.permissions ?? new DummyPermissionChecker()
  const activityLog = deps.activityLog ?? new DummyUnitActivityLog()
  const rules = deps.rules ?? unitRules

  const can = (
    actorId: string,
    action: PermissionKey | readonly [PermissionKey, ...PermissionKey[]],
    orgId: string
  ) => permissions.check({ userId: actorId }, action, { orgId })

  const forbidden = () => fail({ error: Err.UNIT_FORBIDDEN, msg: MSG.forbidden })

  return {
    async listUnits(
      orgId: string,
      query: UnitOffsetListQuery,
      actorId?: string
    ): Promise<Result<UnitOffsetListResponse, Code>> {
      if (actorId && !(await can(actorId, "read:unit", orgId))) return forbidden()
      const { rows, total } = await repo.listUnits(orgId, {
        type: query.type,
        isActive: query.isActive,
        search: query.search || undefined,
        page: query.page,
        pageSize: query.pageSize,
      })
      return ok({
        data: {
          items: rows.map(toUnitDto),
          page: query.page,
          pageSize: query.pageSize,
          total,
        },
        msg: "Units retrieved successfully",
      })
    },

    async listUnitOptions(
      orgId: string,
      query: UnitOptionListQuery,
      actorId?: string,
      locale?: string
    ): Promise<Result<OptionListResponse, Code>> {
      if (actorId && !(await can(actorId, "read:unit", orgId))) return forbidden()
      const rows = await repo.listUnitOptions(orgId, {
        locale,
        search: query.search,
        sameTypeAs: query.sameTypeAs,
        type: query.type,
        after: decodeCursor(query.cursor, unitOptionCursorSchema),
        limit: query.limit + 1,
      })
      const page = toCursorPage(rows, query.limit, (row) => ({ name: row.name, id: row.id }))
      return ok({
        data: {
          items: page.items.map(({ id, name }) => ({ id, name })),
          nextCursor: page.nextCursor,
        },
        msg: "Unit options retrieved successfully",
      })
    },

    async getUnit(
      orgId: string,
      id: string,
      actorId?: string
    ): Promise<Result<UnitDto, Code>> {
      if (actorId && !(await can(actorId, "read:unit", orgId))) return forbidden()
      const unit = await repo.findUnit(orgId, id)
      if (!unit) {
        return fail({ error: Err.UNIT_NOT_FOUND, msg: MSG.unitNotFound })
      }
      return ok({
        data: toUnitDto(unit),
        msg: "Unit retrieved successfully",
      })
    },

    async createUnit(
      actorId: string,
      orgId: string,
      input: CreateUnitInput
    ): Promise<Result<UnitDto, WriteCode>> {
      if (!(await can(actorId, "create:unit", orgId))) return forbidden()
      const existing = await repo.findUnitsInScope(orgId)
      const uniqueness = rules.checkUniqueness(
        { name: input.name, symbol: input.symbol },
        existing
      )
      if (!uniqueness.ok) return failWith(uniqueness.violation)

      const nameWrite = planUnitNameWrite({
        name: input.name.trim(),
        nameAr: input.nameAr?.trim() || null,
        nameTranslations: input.nameTranslations,
      })
      if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })

      const created = await repo.insertUnit({
        orgId,
        name: (nameWrite.name ?? input.name).trim(),
        nameAr: nameWrite.nameAr ?? null,
        nameTranslations: nameWrite.translations,
        symbol: input.symbol.trim(),
        type: input.type,
      })

      await activityLog.log({
        action: UNIT_AUDIT_EVENTS.UNIT_CREATED,
        actorId,
        orgId,
        resourceId: created.id,
        metadata: { name: created.name, symbol: created.symbol, type: created.type },
      })

      return ok({
        data: toUnitDto(created),
        msg: "Unit created successfully",
      })
    },

    async updateUnit(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdateUnitInput
    ): Promise<Result<UnitDto, WriteCode>> {
      const perm: PermissionKey =
        input.isActive === false ? "deactivate:unit" : "update:unit"
      if (!(await can(actorId, [perm, "update:unit"], orgId))) return forbidden()
      const unit = await repo.findUnit(orgId, id)
      if (!unit) {
        return fail({ error: Err.UNIT_NOT_FOUND, msg: MSG.unitNotFound })
      }

      const modifiable = rules.checkCanModifyUnit(unit)
      if (modifiable) return failWith(modifiable)

      if (input.name !== undefined || input.symbol !== undefined) {
        const existing = await repo.findUnitsInScope(orgId)
        const uniqueness = rules.checkUniqueness(
          { name: input.name, symbol: input.symbol },
          existing,
          unit.id
        )
        if (!uniqueness.ok) return failWith(uniqueness.violation)
      }

      const nameWrite = planUnitNameWrite({
        name: input.name?.trim(),
        nameAr: input.nameAr === undefined ? undefined : input.nameAr?.trim() || null,
        nameTranslations: input.nameTranslations,
      })
      if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })

      const updated = await repo.updateUnit(unit.id, {
        name: nameWrite.name?.trim(),
        nameAr: nameWrite.nameAr,
        nameTranslations: nameWrite.translations,
        symbol: input.symbol?.trim(),
        isActive: input.isActive,
      })

      if (!updated) {
        return fail({ error: Err.UNIT_NOT_FOUND, msg: MSG.unitNotFound })
      }

      const action =
        input.isActive === false
          ? UNIT_AUDIT_EVENTS.UNIT_DEACTIVATED
          : UNIT_AUDIT_EVENTS.UNIT_UPDATED

      await activityLog.log({
        action,
        actorId,
        orgId,
        resourceId: updated.id,
        metadata: { name: updated.name, symbol: updated.symbol, isActive: updated.isActive },
      })

      return ok({
        data: toUnitDto(updated),
        msg: "Unit updated successfully",
      })
    },

    async deleteUnit(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, "delete:unit", orgId))) return forbidden()
      const unit = await repo.findUnit(orgId, id)
      if (!unit) {
        return fail({ error: Err.UNIT_NOT_FOUND, msg: MSG.unitNotFound })
      }

      const inUse = await repo.isUnitInUse(id)
      const deletable = rules.checkCanDeleteUnit(unit, inUse)
      if (deletable) return failWith(deletable)

      await repo.deleteUnit(id)

      await activityLog.log({
        action: UNIT_AUDIT_EVENTS.UNIT_DELETED,
        actorId,
        orgId,
        resourceId: id,
        metadata: { name: unit.name, symbol: unit.symbol },
      })

      return ok({
        data: { id },
        msg: "Unit deleted successfully",
      })
    },
  }
}
