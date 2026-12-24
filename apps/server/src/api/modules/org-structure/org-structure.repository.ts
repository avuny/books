import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"
import {
  hrBranches,
  mergeTranslationPatch,
  hrDepartments,
  hrEmployees,
  hrGrades,
  hrPositions,
  type DB,
  type HrBranch,
  type HrDepartment,
  type HrEmployee,
  type HrGrade,
  type HrPosition,
  type NewHrBranch,
  type NewHrDepartment,
  type NewHrGrade,
  type NewHrPosition,
  type Tx,
} from "@avuny/db"
import type { OrgStructureStatus } from "@avuny/contracts/org-structure"

// ── filter types ───────────────────────────────────────────────────────────

export type DepartmentListFilters = {
  status?: OrgStructureStatus
  parentId?: string
  search?: string
  page: number
  pageSize: number
}

export type PositionListFilters = {
  status?: OrgStructureStatus
  departmentId?: string
  gradeId?: string
  search?: string
  page: number
  pageSize: number
}

export type BranchListFilters = {
  status?: OrgStructureStatus
  search?: string
  page: number
  pageSize: number
}

export type GradeListFilters = {
  status?: OrgStructureStatus
  search?: string
  page: number
  pageSize: number
}

export type OrgStructureOptionsFilters = {
  search?: string
  after: { name: string; id: string } | null
  limit: number
}

export type OrgStructureOptionRow = { id: string; name: string; sortKey: string }

/** Fields the service may write through `update`. */
export type DepartmentPatch = Partial<
  Pick<
    NewHrDepartment,
    "code" | "nameEn" | "nameAr" | "parentId" | "headEmployeeId" | "status"
  >
> & {
  /**
   * Locales this write changes (#1946 pilot). A merge patch, never the
   * whole map: the repository applies it with the shared atomic merge
   * (`mergeTranslationPatch`), so concurrent writes to different
   * locales both survive.
   */
  nameTranslations?: Record<string, string>
}
export type PositionPatch = Partial<
  Pick<
    NewHrPosition,
    | "code"
    | "titleEn"
    | "titleAr"
    | "departmentId"
    | "gradeId"
    | "headcountPlanned"
    | "status"
  >
>
export type BranchPatch = Partial<
  Pick<NewHrBranch, "code" | "name" | "address" | "status">
>
export type GradePatch = Partial<
  Pick<
    NewHrGrade,
    "code" | "name" | "rank" | "salaryBandMin" | "salaryBandMax" | "status"
  >
>

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveDepartment = (orgId: string) =>
  and(eq(hrDepartments.orgId, orgId), isNull(hrDepartments.deletedAt))
const alivePosition = (orgId: string) =>
  and(eq(hrPositions.orgId, orgId), isNull(hrPositions.deletedAt))
const aliveBranch = (orgId: string) =>
  and(eq(hrBranches.orgId, orgId), isNull(hrBranches.deletedAt))
const aliveGrade = (orgId: string) =>
  and(eq(hrGrades.orgId, orgId), isNull(hrGrades.deletedAt))
const aliveEmployee = (orgId: string) =>
  and(eq(hrEmployees.orgId, orgId), isNull(hrEmployees.deletedAt))

function searchCondition(
  // Columns are typed loosely on purpose: the four tables share the
  // `code` column but each has its own name/title columns, and the
  // concrete PgColumn types differ per table (tableName literal).
  // `AnyPgColumn` is the repo idiom for this (packages/db _helpers).
  table: {
    code: AnyPgColumn
    nameEn?: AnyPgColumn
    nameAr?: AnyPgColumn
    titleEn?: AnyPgColumn
    titleAr?: AnyPgColumn
    name?: AnyPgColumn
  },
  search: string | undefined
): SQL | undefined {
  if (!search) return undefined
  const pattern = `%${escapeLike(search)}%`
  const parts = [ilike(table.code, pattern)]
  if (table.nameEn) parts.push(ilike(table.nameEn, pattern))
  if (table.nameAr) parts.push(ilike(table.nameAr, pattern))
  if (table.titleEn) parts.push(ilike(table.titleEn, pattern))
  if (table.titleAr) parts.push(ilike(table.titleAr, pattern))
  if (table.name) parts.push(ilike(table.name, pattern))
  return or(...parts)
}

/**
 * Department search (#1946 pilot): code and the English base, plus the
 * resolved Arabic name — the map's `ar` entry, falling back to the
 * legacy `name_ar` mirror for rows written before the pilot. Org-scoped
 * by the caller; the expression matches the pilot's index shape.
 */
function departmentSearchCondition(
  search: string | undefined
): SQL | undefined {
  if (!search) return undefined
  const pattern = `%${escapeLike(search)}%`
  return or(
    ilike(hrDepartments.code, pattern),
    ilike(hrDepartments.nameEn, pattern),
    sql`coalesce(${hrDepartments.nameTranslations}->>'ar', ${hrDepartments.nameAr}) ilike ${pattern}`
  )
}

/**
 * Department sort key (#1946 pilot decision): the resolved Arabic name,
 * backed by `ix_hr_department_org_name_ar`.
 */
const departmentSortKey = sql<string>`lower(coalesce(${hrDepartments.nameTranslations}->>'ar', ${hrDepartments.nameEn}))`

async function countWhere(
  exec: DB | Tx,
  table:
    | typeof hrEmployees
    | typeof hrPositions
    | typeof hrDepartments,
  // `and()` returns `SQL | undefined` in drizzle's typings, and
  // `.where()` accepts undefined (no filter) — same as the party repo.
  where: SQL | undefined
): Promise<number> {
  const [counted] = await exec
    .select({ total: sql<number>`count(*)::int` })
    .from(table)
    .where(where)
  return counted?.total ?? 0
}

// ── factory ────────────────────────────────────────────────────────────────

export function createOrgStructureRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /* ------------------------------------------------------------ department */

    async insertDepartment(
      orgId: string,
      values: Omit<NewHrDepartment, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrDepartment> {
      const [row] = await exec(tx)
        .insert(hrDepartments)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Department insert returned no row")
      return row
    },

    async findDepartmentById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrDepartment | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrDepartments)
        .where(and(aliveDepartment(orgId), eq(hrDepartments.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findDepartmentByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrDepartment | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrDepartments)
        .where(and(aliveDepartment(orgId), eq(hrDepartments.code, code)))
        .limit(1)
      return row ?? null
    },

    async listDepartments(
      orgId: string,
      filters: DepartmentListFilters,
      tx?: Tx
    ): Promise<{ rows: HrDepartment[]; total: number }> {
      const search = departmentSearchCondition(filters.search)
      const where = and(
        aliveDepartment(orgId),
        filters.status ? eq(hrDepartments.status, filters.status) : undefined,
        filters.parentId
          ? eq(hrDepartments.parentId, filters.parentId)
          : undefined,
        search
      )

      const rows = await exec(tx)
        .select()
        .from(hrDepartments)
        .where(where)
        .orderBy(desc(hrDepartments.createdAt), desc(hrDepartments.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrDepartments)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listDepartmentOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      const sortKey = departmentSortKey
      const search = departmentSearchCondition(filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${hrDepartments.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: hrDepartments.id, name: hrDepartments.nameEn, sortKey })
        .from(hrDepartments)
        .where(and(aliveDepartment(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(hrDepartments.id))
        .limit(filters.limit)
    },

    async updateDepartment(
      orgId: string,
      id: string,
      patch: DepartmentPatch,
      tx?: Tx
    ): Promise<HrDepartment | null> {
      const { nameTranslations, ...rest } = patch
      const [row] = await exec(tx)
        .update(hrDepartments)
        .set({
          ...rest,
          ...(nameTranslations &&
          Object.keys(nameTranslations).length > 0
            ? {
                nameTranslations: mergeTranslationPatch(
                  hrDepartments.nameTranslations,
                  nameTranslations
                ),
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(and(aliveDepartment(orgId), eq(hrDepartments.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Soft-delete: sets `deleted_at`, never removes the row. Returns null
     * when the row is missing or already soft-deleted.
     */
    async softDeleteDepartment(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrDepartment | null> {
      const [row] = await exec(tx)
        .update(hrDepartments)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveDepartment(orgId), eq(hrDepartments.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * SPEC §4 R4 — one org-chart query per depth level: the child
     * departments of the previous level's departments. An empty
     * `parentIds` list reads nothing (no root query is built from it).
     */
    async findChildDepartments(
      orgId: string,
      parentIds: string[],
      tx?: Tx
    ): Promise<HrDepartment[]> {
      if (parentIds.length === 0) return []
      return exec(tx)
        .select()
        .from(hrDepartments)
        .where(
          and(
            aliveDepartment(orgId),
            inArray(hrDepartments.parentId, parentIds)
          )
        )
        .orderBy(asc(departmentSortKey), asc(hrDepartments.id))
    },

    /** Top-level departments: the org chart's roots (level 0). */
    async findRootDepartments(orgId: string, tx?: Tx): Promise<HrDepartment[]> {
      return exec(tx)
        .select()
        .from(hrDepartments)
        .where(
          and(aliveDepartment(orgId), isNull(hrDepartments.parentId))
        )
        .orderBy(asc(departmentSortKey), asc(hrDepartments.id))
    },

    /** SPEC §4 R2 — employees referencing this department. */
    async countEmployeesByDepartment(
      orgId: string,
      departmentId: string,
      tx?: Tx
    ): Promise<number> {
      return countWhere(
        exec(tx),
        hrEmployees,
        and(
          aliveEmployee(orgId),
          eq(hrEmployees.departmentId, departmentId)
        )
      )
    },

    /** SPEC §4 R2 — positions in this department. */
    async countPositionsByDepartment(
      orgId: string,
      departmentId: string,
      tx?: Tx
    ): Promise<number> {
      return countWhere(
        exec(tx),
        hrPositions,
        and(
          alivePosition(orgId),
          eq(hrPositions.departmentId, departmentId)
        )
      )
    },

    /** SPEC §4 R2 — child departments (a parent with children stays). */
    async countChildDepartments(
      orgId: string,
      departmentId: string,
      tx?: Tx
    ): Promise<number> {
      return countWhere(
        exec(tx),
        hrDepartments,
        and(
          aliveDepartment(orgId),
          eq(hrDepartments.parentId, departmentId)
        )
      )
    },

    /* ------------------------------------------------------------ position */

    async insertPosition(
      orgId: string,
      values: Omit<NewHrPosition, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrPosition> {
      const [row] = await exec(tx)
        .insert(hrPositions)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Position insert returned no row")
      return row
    },

    async findPositionById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrPosition | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrPositions)
        .where(and(alivePosition(orgId), eq(hrPositions.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findPositionByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrPosition | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrPositions)
        .where(and(alivePosition(orgId), eq(hrPositions.code, code)))
        .limit(1)
      return row ?? null
    },

    async listPositions(
      orgId: string,
      filters: PositionListFilters,
      tx?: Tx
    ): Promise<{ rows: HrPosition[]; total: number }> {
      const search = searchCondition(hrPositions, filters.search)
      const where = and(
        alivePosition(orgId),
        filters.status ? eq(hrPositions.status, filters.status) : undefined,
        filters.departmentId
          ? eq(hrPositions.departmentId, filters.departmentId)
          : undefined,
        filters.gradeId ? eq(hrPositions.gradeId, filters.gradeId) : undefined,
        search
      )

      const rows = await exec(tx)
        .select()
        .from(hrPositions)
        .where(where)
        .orderBy(desc(hrPositions.createdAt), desc(hrPositions.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrPositions)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listPositionOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      const sortKey = sql<string>`lower(${hrPositions.titleEn})`
      const search = searchCondition(hrPositions, filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${hrPositions.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: hrPositions.id, name: hrPositions.titleEn, sortKey })
        .from(hrPositions)
        .where(and(alivePosition(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(hrPositions.id))
        .limit(filters.limit)
    },

    async updatePosition(
      orgId: string,
      id: string,
      patch: PositionPatch,
      tx?: Tx
    ): Promise<HrPosition | null> {
      const [row] = await exec(tx)
        .update(hrPositions)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(alivePosition(orgId), eq(hrPositions.id, id)))
        .returning()
      return row ?? null
    },

    async softDeletePosition(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrPosition | null> {
      const [row] = await exec(tx)
        .update(hrPositions)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(alivePosition(orgId), eq(hrPositions.id, id)))
        .returning()
      return row ?? null
    },

    /** SPEC §4 R2 — employees holding this position. */
    async countEmployeesByPosition(
      orgId: string,
      positionId: string,
      tx?: Tx
    ): Promise<number> {
      return countWhere(
        exec(tx),
        hrEmployees,
        and(aliveEmployee(orgId), eq(hrEmployees.positionId, positionId))
      )
    },

    /**
     * R3 — ACTIVE holders per position, one grouped query for the
     * whole list page: the vacancy count never costs a query per row.
     */
    async countActiveEmployeesByPositionIds(
      orgId: string,
      positionIds: string[],
      tx?: Tx
    ): Promise<Map<string, number>> {
      if (positionIds.length === 0) return new Map()
      const rows = await exec(tx)
        .select({
          positionId: hrEmployees.positionId,
          total: sql<number>`count(*)::int`,
        })
        .from(hrEmployees)
        .where(
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.status, "ACTIVE"),
            inArray(hrEmployees.positionId, positionIds)
          )
        )
        .groupBy(hrEmployees.positionId)
      return new Map(
        rows
          .filter((r) => r.positionId !== null)
          .map((r) => [r.positionId as string, r.total])
      )
    },

    /* ------------------------------------------------------------ branch */

    async insertBranch(
      orgId: string,
      values: Omit<NewHrBranch, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrBranch> {
      const [row] = await exec(tx)
        .insert(hrBranches)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Branch insert returned no row")
      return row
    },

    async findBranchById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrBranch | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrBranches)
        .where(and(aliveBranch(orgId), eq(hrBranches.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findBranchByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrBranch | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrBranches)
        .where(and(aliveBranch(orgId), eq(hrBranches.code, code)))
        .limit(1)
      return row ?? null
    },

    async listBranches(
      orgId: string,
      filters: BranchListFilters,
      tx?: Tx
    ): Promise<{ rows: HrBranch[]; total: number }> {
      const search = searchCondition(hrBranches, filters.search)
      const where = and(
        aliveBranch(orgId),
        filters.status ? eq(hrBranches.status, filters.status) : undefined,
        search
      )

      const rows = await exec(tx)
        .select()
        .from(hrBranches)
        .where(where)
        .orderBy(desc(hrBranches.createdAt), desc(hrBranches.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrBranches)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listBranchOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      const sortKey = sql<string>`lower(${hrBranches.name})`
      const search = searchCondition(hrBranches, filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${hrBranches.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: hrBranches.id, name: hrBranches.name, sortKey })
        .from(hrBranches)
        .where(and(aliveBranch(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(hrBranches.id))
        .limit(filters.limit)
    },

    async updateBranch(
      orgId: string,
      id: string,
      patch: BranchPatch,
      tx?: Tx
    ): Promise<HrBranch | null> {
      const [row] = await exec(tx)
        .update(hrBranches)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveBranch(orgId), eq(hrBranches.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteBranch(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrBranch | null> {
      const [row] = await exec(tx)
        .update(hrBranches)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveBranch(orgId), eq(hrBranches.id, id)))
        .returning()
      return row ?? null
    },

    /* ------------------------------------------------------------ grade */

    async insertGrade(
      orgId: string,
      values: Omit<NewHrGrade, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrGrade> {
      const [row] = await exec(tx)
        .insert(hrGrades)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Grade insert returned no row")
      return row
    },

    async findGradeById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrGrade | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrGrades)
        .where(and(aliveGrade(orgId), eq(hrGrades.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findGradeByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrGrade | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrGrades)
        .where(and(aliveGrade(orgId), eq(hrGrades.code, code)))
        .limit(1)
      return row ?? null
    },

    async listGrades(
      orgId: string,
      filters: GradeListFilters,
      tx?: Tx
    ): Promise<{ rows: HrGrade[]; total: number }> {
      const search = searchCondition(hrGrades, filters.search)
      const where = and(
        aliveGrade(orgId),
        filters.status ? eq(hrGrades.status, filters.status) : undefined,
        search
      )

      const rows = await exec(tx)
        .select()
        .from(hrGrades)
        .where(where)
        .orderBy(desc(hrGrades.createdAt), desc(hrGrades.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrGrades)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listGradeOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      const sortKey = sql<string>`lower(${hrGrades.name})`
      const search = searchCondition(hrGrades, filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${hrGrades.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: hrGrades.id, name: hrGrades.name, sortKey })
        .from(hrGrades)
        .where(and(aliveGrade(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(hrGrades.id))
        .limit(filters.limit)
    },

    async updateGrade(
      orgId: string,
      id: string,
      patch: GradePatch,
      tx?: Tx
    ): Promise<HrGrade | null> {
      const [row] = await exec(tx)
        .update(hrGrades)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveGrade(orgId), eq(hrGrades.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteGrade(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrGrade | null> {
      const [row] = await exec(tx)
        .update(hrGrades)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveGrade(orgId), eq(hrGrades.id, id)))
        .returning()
      return row ?? null
    },

    /** SPEC §4 R2 — positions using this grade. */
    async countPositionsByGrade(
      orgId: string,
      gradeId: string,
      tx?: Tx
    ): Promise<number> {
      return countWhere(
        exec(tx),
        hrPositions,
        and(alivePosition(orgId), eq(hrPositions.gradeId, gradeId))
      )
    },

    /* ------------------------------------------------------------ employees (read-only) */

    /**
     * One employee row, for head validation (D-ORG-9) and the org
     * chart. The org-structure service never writes employee rows:
     * it only reads them.
     */
    async findEmployeeById(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrEmployee | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrEmployees)
        .where(and(aliveEmployee(orgId), eq(hrEmployees.id, id)))
        .limit(1)
      return row ?? null
    },

    /** Employee rows by id, for org-chart department heads (one query). */
    async findEmployeesByIds(
      orgId: string,
      ids: string[],
      tx?: Tx
    ): Promise<HrEmployee[]> {
      if (ids.length === 0) return []
      return exec(tx)
        .select()
        .from(hrEmployees)
        .where(and(aliveEmployee(orgId), inArray(hrEmployees.id, ids)))
    },

    /**
     * SPEC §4 R4 — one org-chart query per depth level: the employees
     * of the level's departments. An empty `departmentIds` list reads
     * nothing.
     */
    async findEmployeesByDepartmentIds(
      orgId: string,
      departmentIds: string[],
      tx?: Tx
    ): Promise<HrEmployee[]> {
      if (departmentIds.length === 0) return []
      return exec(tx)
        .select()
        .from(hrEmployees)
        .where(
          and(
            aliveEmployee(orgId),
            inArray(hrEmployees.departmentId, departmentIds)
          )
        )
        .orderBy(asc(hrEmployees.firstNameEn), asc(hrEmployees.id))
    },

    /** Employees with no department: the chart's unassigned roots. */
    async findEmployeesWithoutDepartment(
      orgId: string,
      tx?: Tx
    ): Promise<HrEmployee[]> {
      return exec(tx)
        .select()
        .from(hrEmployees)
        .where(
          and(aliveEmployee(orgId), isNull(hrEmployees.departmentId))
        )
        .orderBy(asc(hrEmployees.firstNameEn), asc(hrEmployees.id))
    },

    /** Positions by id, for org-chart position titles (one query). */
    async findPositionsByIds(
      orgId: string,
      positionIds: string[],
      tx?: Tx
    ): Promise<HrPosition[]> {
      if (positionIds.length === 0) return []
      return exec(tx)
        .select()
        .from(hrPositions)
        .where(
          and(alivePosition(orgId), inArray(hrPositions.id, positionIds))
        )
    },
    /* ------------------------------------------------- HR reports (#476) */

    /**
     * Department labels for HR report aggregate rows (D-REP-6):
     * slim id -> nameEn read, organization-scoped. An id with no
     * live department is absent from the map (the report row then
     * carries a null name).
     */
    async findDepartmentNames(
      orgId: string,
      departmentIds: readonly string[],
      tx?: Tx
    ): Promise<Map<string, string>> {
      if (departmentIds.length === 0) return new Map()
      const rows = await exec(tx)
        .select({ id: hrDepartments.id, name: hrDepartments.nameEn })
        .from(hrDepartments)
        .where(
          and(
            aliveDepartment(orgId),
            inArray(hrDepartments.id, [...departmentIds])
          )
        )
      return new Map(rows.map((row) => [row.id, row.name]))
    },

    /** HR-branch (work unit) labels for HR report aggregate rows. */
    async findBranchNames(
      orgId: string,
      branchIds: readonly string[],
      tx?: Tx
    ): Promise<Map<string, string>> {
      if (branchIds.length === 0) return new Map()
      const rows = await exec(tx)
        .select({ id: hrBranches.id, name: hrBranches.name })
        .from(hrBranches)
        .where(and(aliveBranch(orgId), inArray(hrBranches.id, [...branchIds])))
      return new Map(rows.map((row) => [row.id, row.name]))
    },

  }
}

export type OrgStructureRepository = ReturnType<
  typeof createOrgStructureRepository
>
