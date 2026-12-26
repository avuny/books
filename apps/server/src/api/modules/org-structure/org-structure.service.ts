import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  BRANCH_AUDIT_EVENTS,
  DEPARTMENT_AUDIT_EVENTS,
  GRADE_AUDIT_EVENTS,
  ORG_CHART_MAX_DEPTH,
  POSITION_AUDIT_EVENTS,
  ORG_STRUCTURE_NAME_MAX_LENGTH,
  OrgStructureErrorCode,
  BranchOptionCursorSchema,
  DepartmentOptionCursorSchema,
  GradeOptionCursorSchema,
  PositionOptionCursorSchema,
  type BranchDto,
  type BranchOffsetListQuery,
  type BranchOffsetListResponse,
  type BranchOptionsQuery,
  type CreateBranchInput,
  type CreateDepartmentInput,
  type CreateGradeInput,
  type CreatePositionInput,
  type DeleteBranchResponse,
  type DeleteDepartmentResponse,
  type DeleteGradeResponse,
  type DeletePositionResponse,
  type DepartmentDto,
  type DepartmentOffsetListQuery,
  type DepartmentOffsetListResponse,
  type DepartmentOptionsQuery,
  type GradeDto,
  type GradeOffsetListQuery,
  type GradeOffsetListResponse,
  type GradeOptionsQuery,
  type OrgChartDepartmentNode,
  type OrgChartEmployeeNode,
  type OrgChartResponse,
  type OrgStructureStatus,
  type PositionDto,
  type PositionOffsetListQuery,
  type PositionOffsetListResponse,
  type PositionOptionsQuery,
  type UpdateBranchInput,
  type UpdateDepartmentInput,
  type UpdateGradeInput,
  type UpdatePositionInput,
} from "@avuny/contracts/org-structure"
import {
  planTranslationMerge,
  validateTranslationWrite,
  TranslationErrorCode,
} from "@avuny/contracts/translations"
import { locales } from "@avuny/i18n"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import type {
  HrBranch,
  HrDepartment,
  HrEmployee,
  HrGrade,
  HrPosition,
} from "@avuny/db"
import {
  auditSensitiveRead,
  type SensitiveReadSurface,
} from "../hr-security/index.js"
import {
  toBranchDto,
  toBranchListItemDto,
  toDepartmentDto,
  toDepartmentListItemDto,
  toGradeDto,
  toGradeListItemDto,
  toPositionDto,
  toPositionListItemDto,
} from "./org-structure.mapper.js"
import { ORG_STRUCTURE_PERMISSIONS as P } from "./org-structure.permissions.js"
import type {
  BranchPatch,
  DepartmentPatch,
  GradePatch,
  PositionPatch,
} from "./org-structure.repository.js"
import {
  isDepartmentDeletable,
  isGradeDeletable,
  isPositionDeletable,
  isValidSalaryBand,
  vacancyForPosition,
  wouldCreateDepartmentCycle,
} from "./org-structure.rules.js"
import type {
  CanDisableResult,
  OrgStructureScope,
  OrgStructureServiceDeps,
} from "./org-structure.types.js"

type Code = OrgStructureErrorCode | RoleErrorCode | TranslationErrorCode

/**
 * Department name write plan (#1946 pilot dual-write). The English base
 * stays in `nameEn` and the legacy `nameAr` column stays as its mirror
 * until the pilot's second PR; the map carries the other locales.
 *
 * - A supplied `nameTranslations` map is validated by the shared helper
 *   (enabled locales from `@avuny/i18n`, the field's 150 limit); `en`
 *   inside the map means the base.
 * - The legacy fields and the map must agree when both are sent: a
 *   conflicting `nameEn`/`nameAr` against `en`/`ar` in the map is
 *   refused (422) rather than one silently winning.
 * - Whichever surface carries the Arabic name, both stores get it:
 *   `nameAr` mirrors the map's `ar`, and a legacy-only `nameAr` write
 *   lands in the map as its `ar` entry.
 * - Deleting a locale (removing its key) is not expressible yet: the
 *   write-map contract carries non-empty strings only, so no delete
 *   surface is invented here.
 */
type DepartmentNameWrite =
  | {
      ok: true
      nameEn?: string
      nameAr?: string
      /** Merge patch for the map; empty when no locale changes. */
      translations: Record<string, string>
    }
  | Failure

function planDepartmentNameWrite(input: {
  nameEn?: string
  nameAr?: string
  nameTranslations?: Record<string, string>
}): DepartmentNameWrite {
  let base = input.nameEn
  let translations: Record<string, string> = {}

  if (input.nameTranslations !== undefined) {
    const validated = validateTranslationWrite(input.nameTranslations, {
      enabledLocales: locales,
      maxLength: ORG_STRUCTURE_NAME_MAX_LENGTH,
    })
    if (!validated.ok) {
      const issue = validated.issues[0]
      return stop(
        issue?.code ?? TranslationErrorCode.TRANSLATION_MAP_INVALID,
        issue?.message ?? "The name translations are not valid"
      )
    }
    const plan = planTranslationMerge(validated)
    if (
      plan.base !== undefined &&
      base !== undefined &&
      plan.base !== base
    ) {
      return stop(
        TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        "nameEn and nameTranslations.en disagree on the English name"
      )
    }
    base = plan.base ?? base
    translations = { ...plan.patch }
  }

  if (
    input.nameAr !== undefined &&
    translations.ar !== undefined &&
    input.nameAr !== translations.ar
  ) {
    return stop(
      TranslationErrorCode.TRANSLATION_VALUE_INVALID,
      "nameAr and nameTranslations.ar disagree on the Arabic name"
    )
  }
  const nameAr = translations.ar ?? input.nameAr
  if (nameAr !== undefined) translations = { ...translations, ar: nameAr }

  return { ok: true, nameEn: base, nameAr, translations }
}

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

const moduleDisabled = (code: OrgStructureErrorCode): Failure => ({
  ok: false as const,
  error: code,
  msg: "HR is disabled for this organization",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Org-structure service (HR 02, #465).
 *
 * Scope (D-EMP-8, security SPEC R3) — applied HERE, in the service;
 * routes only check the permission. Departments, positions, branches
 * and grades are structural, not personal: scope narrows NOTHING on
 * their CRUD — anyone holding the permission sees the whole structure.
 * Scope applies only to the employee nodes of the org chart (AC4),
 * through the same resolver the employee service uses. The live
 * resolver (#464, D-HR-22) reads the actor's `hr_scope` grants, so
 * "direct-reports" and "own" are live and no scope grant resolves
 * to "own". The own/direct-reports paths are also covered by unit
 * tests with a fake resolver.
 *
 * Permission vs gate (D-EMP-5) — lead precedent: the permission check
 * runs FIRST, then the module gate, and only on writes. Reads are not
 * gated, so data stays readable while `hr_core` is disabled (H11).
 *
 * Sensitive fields (D-ORG-10, SPEC R3/H7) — the service asks the
 * permission checker for `read_sensitive:hr-grade` and passes the
 * boolean to the mapper; `get` nulls the band without it, and `list`
 * never carries it at all. Every unmasked band disclosure (grade
 * detail, and create/update responses) first writes a required
 * `hr_grade.sensitive_read` audit entry (D-HR-21, D-SEC-2/3); if that
 * write fails the response band is nulled instead. Masked, denied, 404
 * and list responses write no such entry. No sensitive value ever goes
 * into an audit-log entry or a log line.
 *
 * Codes (D-ORG-1) — client-supplied, unique per organization; a
 * duplicate is refused with HR_<RESOURCE>_CODE_CONFLICT, 409.
 *
 * Statuses — ACTIVE / INACTIVE only, no DRAFT anywhere in org
 * structure. Create always starts ACTIVE (set by the service, never
 * by the client); INACTIVE is how a referenced record is retired
 * instead of deleted (R2).
 *
 * Vacancy (R3) — headcount_planned is advice only: the position DTO
 * carries `vacancyCount` (plan minus ACTIVE holders, floored at 0)
 * and `headcountExceeded` as a warning, never a block.
 */
export function createOrgStructureService(deps: OrgStructureServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (lead precedent). Permission is checked
   * BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string,
    code: OrgStructureErrorCode
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_core"] !== "enabled") return moduleDisabled(code)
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
   * D-SEC-2/3 — audit an unmasked band disclosure before returning it.
   * False means the required entry failed: rebuild the DTO masked.
   * Callers emit only when `includeSensitive` is true, after any
   * state-change audit entry.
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
      action: GRADE_AUDIT_EVENTS.SENSITIVE_READ,
      resourceId,
      grant: P.GRADE_READ_SENSITIVE,
      surface,
    })

  /** D-EMP-8 — resolve the actor's scope via the required resolver (#464). */
  const resolveScope = async (
    actorId: string,
    orgId: string
  ): Promise<{ scope: OrgStructureScope; employeeId: string | null }> => {
    return deps.scope.resolve(actorId, orgId)
  }

  /** D-EMP-8 — single-employee visibility: out-of-scope rows are hidden. */
  const isEmployeeVisible = (
    row: HrEmployee,
    resolved: { scope: OrgStructureScope; employeeId: string | null }
  ): boolean => {
    if (resolved.scope === "all") return true
    // A scoped actor with no linked employee row sees nothing.
    if (!resolved.employeeId) return false
    if (row.id === resolved.employeeId) return true
    return (
      resolved.scope === "direct-reports" &&
      row.managerId === resolved.employeeId
    )
  }

  /** D-ORG-10 — does the actor hold `read_sensitive:hr-grade`? */
  const canReadGradeSensitive = (actorId: string, orgId: string) =>
    can(actorId, P.GRADE_READ_SENSITIVE, orgId)

  /**
   * SPEC §4 R1 — the proposed parent must exist and must not create a
   * cycle. Runs inside the write transaction; rows are read with the
   * transaction handle. A parent row that no longer resolves ends the
   * walk (soft references: a dangling link is not a cycle).
   */
  const assertNoDepartmentCycle = async (
    orgId: string,
    departmentId: string,
    newParentId: string,
    tx: Parameters<typeof repo.findDepartmentById>[2]
  ): Promise<Outcome<true>> => {
    const cycle = await wouldCreateDepartmentCycle(
      departmentId,
      newParentId,
      async (id) => {
        const row = await repo.findDepartmentById(orgId, id, tx)
        return row?.parentId
      }
    )
    if (cycle) {
      return stop(
        OrgStructureErrorCode.HR_DEPARTMENT_CYCLE,
        "The parent department would create a reporting cycle"
      )
    }
    return { ok: true as const, value: true as const }
  }

  /* ---------------------------------------------------------- department */

  async function createDepartment(
    actorId: string,
    orgId: string,
    input: CreateDepartmentInput
  ): Promise<Result<DepartmentDto, Code>> {
    if (!(await can(actorId, P.DEPARTMENT_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_DEPARTMENT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    // A supplied parent must exist in this organization.
    if (input.parentId !== undefined && input.parentId !== null) {
      const parent = await repo.findDepartmentById(orgId, input.parentId)
      if (!parent) {
        return toFailure(
          stop(
            OrgStructureErrorCode.HR_DEPARTMENT_PARENT_NOT_FOUND,
            "The parent department could not be found in this organization"
          )
        )
      }
    }

    // A supplied head must be an employee of this organization.
    if (input.headEmployeeId !== undefined && input.headEmployeeId !== null) {
      const head = await repo.findEmployeeById(orgId, input.headEmployeeId)
      if (!head) {
        return toFailure(
          stop(
            OrgStructureErrorCode.HR_DEPARTMENT_HEAD_NOT_FOUND,
            "The department head could not be found in this organization"
          )
        )
      }
    }

    // D-ORG-1: the code is client-supplied and unique per organization.
    const clash = await repo.findDepartmentByCode(orgId, input.code)
    if (clash) {
      return toFailure(
        stop(
          OrgStructureErrorCode.HR_DEPARTMENT_CODE_CONFLICT,
          "A department with this code already exists in this organization"
        )
      )
    }

    const nameWrite = planDepartmentNameWrite(input)
    if (!nameWrite.ok) return toFailure(nameWrite)

    const row = await repo.insertDepartment(orgId, {
      // Initial status is always ACTIVE, set by the service.
      status: "ACTIVE",
      code: input.code,
      nameEn: nameWrite.nameEn ?? input.nameEn,
      nameAr: nameWrite.nameAr ?? input.nameAr,
      nameTranslations: nameWrite.translations,
      parentId: input.parentId ?? null,
      headEmployeeId: input.headEmployeeId ?? null,
    })

    const dto = toDepartmentDto(row)
    await audit(orgId, actorId, DEPARTMENT_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    return ok({ data: dto, msg: "Department created" })
  }

  async function getDepartment(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DepartmentDto, Code>> {
    if (!(await can(actorId, P.DEPARTMENT_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findDepartmentById(orgId, id)
    if (!row) {
      return toFailure(
        stop(
          OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND,
          "Department not found"
        )
      )
    }
    return ok({ data: toDepartmentDto(row), msg: "Department retrieved" })
  }

  async function listDepartments(
    actorId: string,
    orgId: string,
    query: DepartmentOffsetListQuery
  ): Promise<Result<DepartmentOffsetListResponse, Code>> {
    if (!(await can(actorId, P.DEPARTMENT_LIST, orgId)))
      return toFailure(forbidden())

    const { rows, total } = await repo.listDepartments(orgId, {
      status: query.status,
      parentId: query.parentId,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toDepartmentListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Departments retrieved",
    })
  }

  async function listDepartmentOptions(
    actorId: string,
    orgId: string,
    query: DepartmentOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.DEPARTMENT_LIST, orgId)))
      return toFailure(forbidden())

    const after = decodeCursor(query.cursor, DepartmentOptionCursorSchema)
    const rows = await repo.listDepartmentOptions(orgId, {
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
      msg: "Department options retrieved",
    })
  }

  async function updateDepartment(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateDepartmentInput
  ): Promise<Result<DepartmentDto, Code>> {
    if (!(await can(actorId, P.DEPARTMENT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_DEPARTMENT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrDepartment>> => {
        const current = await repo.findDepartmentById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND,
            "Department not found"
          )
        }

        // A new parent must exist and must not create a cycle (R1).
        if (input.parentId !== undefined && input.parentId !== null) {
          const parent = await repo.findDepartmentById(orgId, input.parentId, tx)
          if (!parent) {
            return stop(
              OrgStructureErrorCode.HR_DEPARTMENT_PARENT_NOT_FOUND,
              "The parent department could not be found in this organization"
            )
          }
          const cycle = await assertNoDepartmentCycle(
            orgId,
            id,
            input.parentId,
            tx
          )
          if (!cycle.ok) return cycle
        }

        // A new head must be an employee of this organization.
        if (input.headEmployeeId !== undefined && input.headEmployeeId !== null) {
          const head = await repo.findEmployeeById(orgId, input.headEmployeeId, tx)
          if (!head) {
            return stop(
              OrgStructureErrorCode.HR_DEPARTMENT_HEAD_NOT_FOUND,
              "The department head could not be found in this organization"
            )
          }
        }

        // D-ORG-1: a new code must stay unique per organization.
        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findDepartmentByCode(orgId, input.code, tx)
          if (clash && clash.id !== id) {
            return stop(
              OrgStructureErrorCode.HR_DEPARTMENT_CODE_CONFLICT,
              "A department with this code already exists in this organization"
            )
          }
        }

        const nameWrite = planDepartmentNameWrite(input)
        if (!nameWrite.ok) return nameWrite

        const patch: DepartmentPatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (nameWrite.nameEn !== undefined) patch.nameEn = nameWrite.nameEn
        if (nameWrite.nameAr !== undefined) patch.nameAr = nameWrite.nameAr
        if (Object.keys(nameWrite.translations).length > 0)
          patch.nameTranslations = nameWrite.translations
        if (input.parentId !== undefined) patch.parentId = input.parentId
        if (input.headEmployeeId !== undefined)
          patch.headEmployeeId = input.headEmployeeId
        if (input.status !== undefined) patch.status = input.status

        const updated = await repo.updateDepartment(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND,
            "Department not found"
          )
        }
        return { ok: true, value: updated }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    const dto = toDepartmentDto(outcome.value)
    // Audit metadata carries field names only — never values.
    await audit(orgId, actorId, DEPARTMENT_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateDepartmentInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Department updated" })
  }

  async function deleteDepartment(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteDepartmentResponse, Code>> {
    if (!(await can(actorId, P.DEPARTMENT_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_DEPARTMENT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: OrgStructureStatus }>> => {
        const current = await repo.findDepartmentById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND,
            "Department not found"
          )
        }

        // SPEC §4 R2: employees, positions or child departments still
        // referencing the row block deletion; mark INACTIVE instead.
        const [employeeCount, positionCount, childDepartmentCount] =
          await Promise.all([
            repo.countEmployeesByDepartment(orgId, id, tx),
            repo.countPositionsByDepartment(orgId, id, tx),
            repo.countChildDepartments(orgId, id, tx),
          ])
        if (
          !isDepartmentDeletable({
            employeeCount,
            positionCount,
            childDepartmentCount,
          })
        ) {
          return stop(
            OrgStructureErrorCode.HR_DEPARTMENT_REFERENCED,
            "This department is still referenced and cannot be deleted"
          )
        }

        const deleted = await repo.softDeleteDepartment(orgId, id, tx)
        if (!deleted) {
          return stop(
            OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND,
            "Department not found"
          )
        }
        return {
          ok: true,
          value: { id, status: current.status as OrgStructureStatus },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, DEPARTMENT_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Department deleted" })
  }

  /* ------------------------------------------------------------ position */

  async function createPosition(
    actorId: string,
    orgId: string,
    input: CreatePositionInput
  ): Promise<Result<PositionDto, Code>> {
    if (!(await can(actorId, P.POSITION_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_POSITION_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    // A supplied department must exist in this organization.
    if (input.departmentId !== undefined && input.departmentId !== null) {
      const department = await repo.findDepartmentById(orgId, input.departmentId)
      if (!department) {
        return toFailure(
          stop(
            OrgStructureErrorCode.HR_POSITION_DEPARTMENT_NOT_FOUND,
            "The department could not be found in this organization"
          )
        )
      }
    }

    // A supplied grade must exist in this organization.
    if (input.gradeId !== undefined && input.gradeId !== null) {
      const grade = await repo.findGradeById(orgId, input.gradeId)
      if (!grade) {
        return toFailure(
          stop(
            OrgStructureErrorCode.HR_POSITION_GRADE_NOT_FOUND,
            "The grade could not be found in this organization"
          )
        )
      }
    }

    const clash = await repo.findPositionByCode(orgId, input.code)
    if (clash) {
      return toFailure(
        stop(
          OrgStructureErrorCode.HR_POSITION_CODE_CONFLICT,
          "A position with this code already exists in this organization"
        )
      )
    }

    const row = await repo.insertPosition(orgId, {
      status: "ACTIVE",
      code: input.code,
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      departmentId: input.departmentId ?? null,
      gradeId: input.gradeId ?? null,
      headcountPlanned: input.headcountPlanned ?? null,
    })

    // A fresh position has no holders: the full plan is vacant.
    const dto = toPositionDto(row, vacancyForPosition(row.headcountPlanned, 0))
    await audit(orgId, actorId, POSITION_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    return ok({ data: dto, msg: "Position created" })
  }

  async function getPosition(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<PositionDto, Code>> {
    if (!(await can(actorId, P.POSITION_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findPositionById(orgId, id)
    if (!row) {
      return toFailure(
        stop(
          OrgStructureErrorCode.HR_POSITION_NOT_FOUND,
          "Position not found"
        )
      )
    }
    const holders = await repo.countActiveEmployeesByPositionIds(orgId, [id])
    return ok({
      data: toPositionDto(
        row,
        vacancyForPosition(row.headcountPlanned, holders.get(id) ?? 0)
      ),
      msg: "Position retrieved",
    })
  }

  async function listPositions(
    actorId: string,
    orgId: string,
    query: PositionOffsetListQuery
  ): Promise<Result<PositionOffsetListResponse, Code>> {
    if (!(await can(actorId, P.POSITION_LIST, orgId)))
      return toFailure(forbidden())

    const { rows, total } = await repo.listPositions(orgId, {
      status: query.status,
      departmentId: query.departmentId,
      gradeId: query.gradeId,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    // R3: one grouped count for the whole page, never one query per row.
    const holders = await repo.countActiveEmployeesByPositionIds(
      orgId,
      rows.map((r) => r.id)
    )
    return ok({
      data: {
        items: rows.map((row) =>
          toPositionListItemDto(
            row,
            vacancyForPosition(row.headcountPlanned, holders.get(row.id) ?? 0)
          )
        ),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Positions retrieved",
    })
  }

  async function listPositionOptions(
    actorId: string,
    orgId: string,
    query: PositionOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.POSITION_LIST, orgId)))
      return toFailure(forbidden())

    const after = decodeCursor(query.cursor, PositionOptionCursorSchema)
    const rows = await repo.listPositionOptions(orgId, {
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
      msg: "Position options retrieved",
    })
  }

  async function updatePosition(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdatePositionInput
  ): Promise<Result<PositionDto, Code>> {
    if (!(await can(actorId, P.POSITION_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_POSITION_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrPosition>> => {
        const current = await repo.findPositionById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_POSITION_NOT_FOUND,
            "Position not found"
          )
        }

        if (input.departmentId !== undefined && input.departmentId !== null) {
          const department = await repo.findDepartmentById(
            orgId,
            input.departmentId,
            tx
          )
          if (!department) {
            return stop(
              OrgStructureErrorCode.HR_POSITION_DEPARTMENT_NOT_FOUND,
              "The department could not be found in this organization"
            )
          }
        }

        if (input.gradeId !== undefined && input.gradeId !== null) {
          const grade = await repo.findGradeById(orgId, input.gradeId, tx)
          if (!grade) {
            return stop(
              OrgStructureErrorCode.HR_POSITION_GRADE_NOT_FOUND,
              "The grade could not be found in this organization"
            )
          }
        }

        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findPositionByCode(orgId, input.code, tx)
          if (clash && clash.id !== id) {
            return stop(
              OrgStructureErrorCode.HR_POSITION_CODE_CONFLICT,
              "A position with this code already exists in this organization"
            )
          }
        }

        const patch: PositionPatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (input.titleEn !== undefined) patch.titleEn = input.titleEn
        if (input.titleAr !== undefined) patch.titleAr = input.titleAr
        if (input.departmentId !== undefined)
          patch.departmentId = input.departmentId
        if (input.gradeId !== undefined) patch.gradeId = input.gradeId
        if (input.headcountPlanned !== undefined)
          patch.headcountPlanned = input.headcountPlanned
        if (input.status !== undefined) patch.status = input.status

        const updated = await repo.updatePosition(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            OrgStructureErrorCode.HR_POSITION_NOT_FOUND,
            "Position not found"
          )
        }
        return { ok: true, value: updated }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    const holders = await repo.countActiveEmployeesByPositionIds(orgId, [id])
    const dto = toPositionDto(
      outcome.value,
      vacancyForPosition(
        outcome.value.headcountPlanned,
        holders.get(id) ?? 0
      )
    )
    await audit(orgId, actorId, POSITION_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdatePositionInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Position updated" })
  }

  async function deletePosition(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeletePositionResponse, Code>> {
    if (!(await can(actorId, P.POSITION_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_POSITION_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: OrgStructureStatus }>> => {
        const current = await repo.findPositionById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_POSITION_NOT_FOUND,
            "Position not found"
          )
        }

        // SPEC §4 R2: employees holding the position block deletion;
        // mark INACTIVE instead.
        const employeeCount = await repo.countEmployeesByPosition(orgId, id, tx)
        if (!isPositionDeletable({ employeeCount })) {
          return stop(
            OrgStructureErrorCode.HR_POSITION_REFERENCED,
            "This position is still held by employees and cannot be deleted"
          )
        }

        const deleted = await repo.softDeletePosition(orgId, id, tx)
        if (!deleted) {
          return stop(
            OrgStructureErrorCode.HR_POSITION_NOT_FOUND,
            "Position not found"
          )
        }
        return {
          ok: true,
          value: { id, status: current.status as OrgStructureStatus },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, POSITION_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Position deleted" })
  }

  /* ------------------------------------------------------------ branch */

  async function createBranch(
    actorId: string,
    orgId: string,
    input: CreateBranchInput
  ): Promise<Result<BranchDto, Code>> {
    if (!(await can(actorId, P.BRANCH_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_BRANCH_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const clash = await repo.findBranchByCode(orgId, input.code)
    if (clash) {
      return toFailure(
        stop(
          OrgStructureErrorCode.HR_BRANCH_CODE_CONFLICT,
          "A branch with this code already exists in this organization"
        )
      )
    }

    const row = await repo.insertBranch(orgId, {
      status: "ACTIVE",
      code: input.code,
      name: input.name,
      address: input.address ?? null,
    })

    const dto = toBranchDto(row)
    await audit(orgId, actorId, BRANCH_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    return ok({ data: dto, msg: "Branch created" })
  }

  async function getBranch(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<BranchDto, Code>> {
    if (!(await can(actorId, P.BRANCH_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findBranchById(orgId, id)
    if (!row) {
      return toFailure(
        stop(OrgStructureErrorCode.HR_BRANCH_NOT_FOUND, "Branch not found")
      )
    }
    return ok({ data: toBranchDto(row), msg: "Branch retrieved" })
  }

  async function listBranches(
    actorId: string,
    orgId: string,
    query: BranchOffsetListQuery
  ): Promise<Result<BranchOffsetListResponse, Code>> {
    if (!(await can(actorId, P.BRANCH_LIST, orgId)))
      return toFailure(forbidden())

    const { rows, total } = await repo.listBranches(orgId, {
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toBranchListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Branches retrieved",
    })
  }

  async function listBranchOptions(
    actorId: string,
    orgId: string,
    query: BranchOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.BRANCH_LIST, orgId)))
      return toFailure(forbidden())

    const after = decodeCursor(query.cursor, BranchOptionCursorSchema)
    const rows = await repo.listBranchOptions(orgId, {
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
      msg: "Branch options retrieved",
    })
  }

  async function updateBranch(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateBranchInput
  ): Promise<Result<BranchDto, Code>> {
    if (!(await can(actorId, P.BRANCH_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_BRANCH_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrBranch>> => {
        const current = await repo.findBranchById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_BRANCH_NOT_FOUND,
            "Branch not found"
          )
        }

        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findBranchByCode(orgId, input.code, tx)
          if (clash && clash.id !== id) {
            return stop(
              OrgStructureErrorCode.HR_BRANCH_CODE_CONFLICT,
              "A branch with this code already exists in this organization"
            )
          }
        }

        const patch: BranchPatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (input.name !== undefined) patch.name = input.name
        if (input.address !== undefined) patch.address = input.address
        if (input.status !== undefined) patch.status = input.status

        const updated = await repo.updateBranch(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            OrgStructureErrorCode.HR_BRANCH_NOT_FOUND,
            "Branch not found"
          )
        }
        return { ok: true, value: updated }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    const dto = toBranchDto(outcome.value)
    await audit(orgId, actorId, BRANCH_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateBranchInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Branch updated" })
  }

  async function deleteBranch(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteBranchResponse, Code>> {
    if (!(await can(actorId, P.BRANCH_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_BRANCH_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    // D-ORG-7: SPEC §4 R2 does not block branch deletion on employee
    // references (department, position and grade only). The
    // employee's branch_id is a soft reference and dangles, exactly
    // as the employee service already tolerates (D-EMP-1).
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: OrgStructureStatus }>> => {
        const current = await repo.findBranchById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_BRANCH_NOT_FOUND,
            "Branch not found"
          )
        }

        const deleted = await repo.softDeleteBranch(orgId, id, tx)
        if (!deleted) {
          return stop(
            OrgStructureErrorCode.HR_BRANCH_NOT_FOUND,
            "Branch not found"
          )
        }
        return {
          ok: true,
          value: { id, status: current.status as OrgStructureStatus },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, BRANCH_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Branch deleted" })
  }

  /* ------------------------------------------------------------ grade */

  async function createGrade(
    actorId: string,
    orgId: string,
    input: CreateGradeInput
  ): Promise<Result<GradeDto, Code>> {
    if (!(await can(actorId, P.GRADE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_GRADE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    // Service-level band check for direct callers (the route schema
    // already rejects min > max with 422).
    if (
      !isValidSalaryBand(input.salaryBandMin, input.salaryBandMax)
    ) {
      return toFailure(
        stop(
          OrgStructureErrorCode.HR_GRADE_INVALID_BAND,
          "The salary band minimum must not be above the maximum"
        )
      )
    }

    const clash = await repo.findGradeByCode(orgId, input.code)
    if (clash) {
      return toFailure(
        stop(
          OrgStructureErrorCode.HR_GRADE_CODE_CONFLICT,
          "A grade with this code already exists in this organization"
        )
      )
    }

    const row = await repo.insertGrade(orgId, {
      status: "ACTIVE",
      code: input.code,
      name: input.name,
      rank: input.rank,
      salaryBandMin: input.salaryBandMin ?? null,
      salaryBandMax: input.salaryBandMax ?? null,
    })

    const includeSensitive = await canReadGradeSensitive(actorId, orgId)
    let dto = toGradeDto(row, includeSensitive)
    // Audit metadata carries the code only — never a sensitive value.
    await audit(orgId, actorId, GRADE_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    if (
      includeSensitive &&
      !(await auditSensitive(orgId, actorId, dto.id, "create"))
    ) {
      dto = toGradeDto(row, false)
    }
    return ok({ data: dto, msg: "Grade created" })
  }

  async function getGrade(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<GradeDto, Code>> {
    if (!(await can(actorId, P.GRADE_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findGradeById(orgId, id)
    if (!row) {
      return toFailure(
        stop(OrgStructureErrorCode.HR_GRADE_NOT_FOUND, "Grade not found")
      )
    }
    const includeSensitive = await canReadGradeSensitive(actorId, orgId)
    let dto = toGradeDto(row, includeSensitive)
    if (
      includeSensitive &&
      !(await auditSensitive(orgId, actorId, row.id, "detail"))
    ) {
      dto = toGradeDto(row, false)
    }
    return ok({
      data: dto,
      msg: "Grade retrieved",
    })
  }

  async function listGrades(
    actorId: string,
    orgId: string,
    query: GradeOffsetListQuery
  ): Promise<Result<GradeOffsetListResponse, Code>> {
    if (!(await can(actorId, P.GRADE_LIST, orgId)))
      return toFailure(forbidden())

    const { rows, total } = await repo.listGrades(orgId, {
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toGradeListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Grades retrieved",
    })
  }

  async function listGradeOptions(
    actorId: string,
    orgId: string,
    query: GradeOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.GRADE_LIST, orgId)))
      return toFailure(forbidden())

    const after = decodeCursor(query.cursor, GradeOptionCursorSchema)
    const rows = await repo.listGradeOptions(orgId, {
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
      msg: "Grade options retrieved",
    })
  }

  async function updateGrade(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateGradeInput
  ): Promise<Result<GradeDto, Code>> {
    if (!(await can(actorId, P.GRADE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_GRADE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrGrade>> => {
        const current = await repo.findGradeById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_GRADE_NOT_FOUND,
            "Grade not found"
          )
        }

        // The merged band must stay ordered (min <= max).
        const mergedMin =
          input.salaryBandMin !== undefined
            ? input.salaryBandMin
            : current.salaryBandMin
        const mergedMax =
          input.salaryBandMax !== undefined
            ? input.salaryBandMax
            : current.salaryBandMax
        if (!isValidSalaryBand(mergedMin, mergedMax)) {
          return stop(
            OrgStructureErrorCode.HR_GRADE_INVALID_BAND,
            "The salary band minimum must not be above the maximum"
          )
        }

        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findGradeByCode(orgId, input.code, tx)
          if (clash && clash.id !== id) {
            return stop(
              OrgStructureErrorCode.HR_GRADE_CODE_CONFLICT,
              "A grade with this code already exists in this organization"
            )
          }
        }

        const patch: GradePatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (input.name !== undefined) patch.name = input.name
        if (input.rank !== undefined) patch.rank = input.rank
        if (input.salaryBandMin !== undefined)
          patch.salaryBandMin = input.salaryBandMin
        if (input.salaryBandMax !== undefined)
          patch.salaryBandMax = input.salaryBandMax
        if (input.status !== undefined) patch.status = input.status

        const updated = await repo.updateGrade(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            OrgStructureErrorCode.HR_GRADE_NOT_FOUND,
            "Grade not found"
          )
        }
        return { ok: true, value: updated }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    const includeSensitive = await canReadGradeSensitive(actorId, orgId)
    let dto = toGradeDto(outcome.value, includeSensitive)
    // Audit metadata carries field names only — never values.
    await audit(orgId, actorId, GRADE_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateGradeInput] !== undefined
      ),
    })
    if (
      includeSensitive &&
      !(await auditSensitive(orgId, actorId, id, "update"))
    ) {
      dto = toGradeDto(outcome.value, false)
    }
    return ok({ data: dto, msg: "Grade updated" })
  }

  async function deleteGrade(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteGradeResponse, Code>> {
    if (!(await can(actorId, P.GRADE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      OrgStructureErrorCode.HR_GRADE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: OrgStructureStatus }>> => {
        const current = await repo.findGradeById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            OrgStructureErrorCode.HR_GRADE_NOT_FOUND,
            "Grade not found"
          )
        }

        // SPEC §4 R2: positions using the grade block deletion; mark
        // INACTIVE instead.
        const positionCount = await repo.countPositionsByGrade(orgId, id, tx)
        if (!isGradeDeletable({ positionCount })) {
          return stop(
            OrgStructureErrorCode.HR_GRADE_REFERENCED,
            "This grade is still used by positions and cannot be deleted"
          )
        }

        const deleted = await repo.softDeleteGrade(orgId, id, tx)
        if (!deleted) {
          return stop(
            OrgStructureErrorCode.HR_GRADE_NOT_FOUND,
            "Grade not found"
          )
        }
        return {
          ok: true,
          value: { id, status: current.status as OrgStructureStatus },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, GRADE_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Grade deleted" })
  }

  /* ------------------------------------------------------------ org chart */

  /**
   * SPEC §4 R4 / AC4 — the org chart is read-only, built from
   * employee.manager_id and department.parent_id, one query per depth
   * level (departments, then the level's employees), depth cap 10.
   * Only employees the caller may see are present (scope-filtered);
   * no sensitive field is ever carried — chart nodes have no national
   * id, birth date or compensation data at all. Reads are not
   * module-gated (D-EMP-5); the endpoint gates on
   * `list:hr-department`.
   */
  async function getOrgChart(
    actorId: string,
    orgId: string
  ): Promise<Result<OrgChartResponse, Code>> {
    if (!(await can(actorId, P.DEPARTMENT_LIST, orgId)))
      return toFailure(forbidden())

    const resolved = await resolveScope(actorId, orgId)

    // Level-by-level department walk. One query per level; the fetch
    // past the cap is the truncation probe (its rows are discarded).
    const levels: HrDepartment[][] = []
    let current = await repo.findRootDepartments(orgId)
    let truncated = false
    while (current.length > 0) {
      if (levels.length >= ORG_CHART_MAX_DEPTH) {
        truncated = true
        break
      }
      levels.push(current)
      current = await repo.findChildDepartments(
        orgId,
        current.map((d) => d.id)
      )
    }
    const depth = levels.length

    // One employee query per department level, plus one for the
    // department-less employees.
    const employeesByDepartment = new Map<string, HrEmployee[]>()
    for (const level of levels) {
      const rows = await repo.findEmployeesByDepartmentIds(
        orgId,
        level.map((d) => d.id)
      )
      for (const row of rows) {
        if (!row.departmentId) continue
        const list = employeesByDepartment.get(row.departmentId) ?? []
        list.push(row)
        employeesByDepartment.set(row.departmentId, list)
      }
    }
    const unassigned = await repo.findEmployeesWithoutDepartment(orgId)

    // Position titles, one query for every position referenced.
    const allEmployees = [
      ...employeesByDepartment.values(),
      unassigned,
    ].flat()
    const visibleEmployees = allEmployees.filter((e) =>
      isEmployeeVisible(e, resolved)
    )
    const positionIds = [
      ...new Set(
        visibleEmployees
          .map((e) => e.positionId)
          .filter((id): id is string => id !== null)
      ),
    ]
    const positions = await repo.findPositionsByIds(orgId, positionIds)
    const positionTitles = new Map(
      positions.map((p) => [p.id, p.titleEn] as const)
    )

    const employeeName = (e: HrEmployee) =>
      `${e.firstNameEn} ${e.lastNameEn}`.trim()

    /** Arrange visible employees of one bucket by manager_id. */
    const arrangeEmployees = (rows: HrEmployee[]): OrgChartEmployeeNode[] => {
      const visible = rows.filter((e) => isEmployeeVisible(e, resolved))
      const nodes = new Map<string, OrgChartEmployeeNode>(
        visible.map((e) => [
          e.id,
          {
            id: e.id,
            code: e.code,
            name: employeeName(e),
            positionId: e.positionId,
            positionTitle: e.positionId
              ? (positionTitles.get(e.positionId) ?? null)
              : null,
            managerId: e.managerId,
            reports: [],
          },
        ])
      )
      const roots: OrgChartEmployeeNode[] = []
      for (const e of visible) {
        const node = nodes.get(e.id)
        if (!node) continue
        // A report nests under its manager only when the manager is a
        // visible employee of the same bucket; otherwise it is a root
        // here (manager in another department, or outside the scope).
        const managerNode =
          e.managerId !== null ? nodes.get(e.managerId) : undefined
        if (managerNode && managerNode !== node) {
          managerNode.reports.push(node)
        } else {
          roots.push(node)
        }
      }
      // A manager cycle in the data (soft references, never a DB
      // failure) cannot loop forever here: every node is placed once,
      // and a node whose manager chain loops is a root.
      return roots
    }

    // Heads, one query: names only, scope-filtered like the rest.
    const headIds = [
      ...new Set(
        levels
          .flat()
          .map((d) => d.headEmployeeId)
          .filter((id): id is string => id !== null)
      ),
    ]
    const heads = await repo.findEmployeesByIds(orgId, headIds)
    const visibleHeads = new Map(
      heads
        .filter((e) => isEmployeeVisible(e, resolved))
        .map((e) => [e.id, { id: e.id, name: employeeName(e) }] as const)
    )

    const buildDepartmentNode = (
      department: HrDepartment,
      levelIndex: number
    ): OrgChartDepartmentNode => {
      const children = (levels[levelIndex + 1] ?? [])
        .filter((d) => d.parentId === department.id)
        .map((d) => buildDepartmentNode(d, levelIndex + 1))
      return {
        id: department.id,
        code: department.code,
        nameEn: department.nameEn,
        nameAr: department.nameAr,
        headEmployee: department.headEmployeeId
          ? (visibleHeads.get(department.headEmployeeId) ?? null)
          : null,
        children,
        employees: arrangeEmployees(
          employeesByDepartment.get(department.id) ?? []
        ),
      }
    }

    const departments = (levels[0] ?? []).map((d) =>
      buildDepartmentNode(d, 0)
    )

    return ok({
      data: {
        departments,
        unassignedEmployees: arrangeEmployees(unassigned),
        depth,
        depthCap: ORG_CHART_MAX_DEPTH,
        truncated,
      },
      msg: "Organization chart retrieved",
    })
  }

  /* ------------------------------------------------------------ canDisable */

  /**
   * Gate wiring (E12, FEATURES-SPEC §6 by analogy, SPEC §2): whether
   * `hr_core` may be disabled for this organization, from this
   * module's side. Blockers as data:
   * - Unresolved drafts: none — org structure has no DRAFT status.
   * - Pending approvals of this module: none exist in v1 (no approval
   *   flow on departments, positions, branches or grades).
   * - Dependent product modules still on: owned by the employee
   *   service's `hr_core` canDisable (the 11 other HR modules); this
   *   module adds no dependent product of its own.
   * - Orphaned records: none expected — department/position/branch/
   *   grade links are soft references (plain uuids, no FK), so
   *   disabling cannot orphan a row; no blocker.
   * Disabling never deletes data and never rewrites records (H11);
   * re-enabling restores the exact prior state. No permission check
   * here: this is called by the feature-switch machinery, which owns
   * the toggle permission (cf. `featureFactsProvider`).
   */
  async function canDisable(_orgId: string): Promise<CanDisableResult> {
    return { allowed: true, blockers: [] }
  }

  return {
    createDepartment,
    getDepartment,
    listDepartments,
    listDepartmentOptions,
    updateDepartment,
    deleteDepartment,
    createPosition,
    getPosition,
    listPositions,
    listPositionOptions,
    updatePosition,
    deletePosition,
    createBranch,
    getBranch,
    listBranches,
    listBranchOptions,
    updateBranch,
    deleteBranch,
    createGrade,
    getGrade,
    listGrades,
    listGradeOptions,
    updateGrade,
    deleteGrade,
    getOrgChart,
    canDisable,
  }
}
