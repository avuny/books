import type {
  HrBranch,
  HrDepartment,
  HrEmployee,
  HrGrade,
  HrPosition,
  NewHrBranch,
  NewHrDepartment,
  NewHrGrade,
  NewHrPosition,
  Tx,
} from "@avuny/db"
import type { ActivityLogOptions } from "../activity-log/index.js"
import type {
  BranchListFilters,
  BranchPatch,
  DepartmentListFilters,
  DepartmentPatch,
  GradeListFilters,
  GradePatch,
  OrgStructureOptionRow,
  OrgStructureOptionsFilters,
  OrgStructureRepository,
  PositionListFilters,
  PositionPatch,
} from "./org-structure.repository.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  ModuleGate,
  OrgStructureScope,
  PermissionChecker,
  ScopeResolver,
} from "./org-structure.types.js"

export const ORG_STRUCTURE_TEST_NOW = new Date("2026-01-01T00:00:00Z")

// -- row factories -----------------------------------------------------------

export function makeDepartmentRow(
  overrides: Partial<HrDepartment> = {}
): HrDepartment {
  return {
    id: "department-1",
    orgId: "org-1",
    code: "TEST-DEPT-001",
    status: "ACTIVE",
    nameEn: "Engineering",
    nameAr: "الهندسة",
    nameTranslations: {},
    parentId: null,
    headEmployeeId: null,
    createdAt: ORG_STRUCTURE_TEST_NOW,
    updatedAt: ORG_STRUCTURE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makePositionRow(
  overrides: Partial<HrPosition> = {}
): HrPosition {
  return {
    id: "position-1",
    orgId: "org-1",
    code: "TEST-POS-001",
    status: "ACTIVE",
    titleEn: "Senior Engineer",
    titleAr: "مهندس أول",
    departmentId: null,
    gradeId: null,
    headcountPlanned: null,
    createdAt: ORG_STRUCTURE_TEST_NOW,
    updatedAt: ORG_STRUCTURE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeBranchRow(overrides: Partial<HrBranch> = {}): HrBranch {
  return {
    id: "branch-1",
    orgId: "org-1",
    code: "TEST-BRANCH-001",
    status: "ACTIVE",
    name: "Cairo branch",
    address: null,
    createdAt: ORG_STRUCTURE_TEST_NOW,
    updatedAt: ORG_STRUCTURE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeGradeRow(overrides: Partial<HrGrade> = {}): HrGrade {
  return {
    id: "grade-1",
    orgId: "org-1",
    code: "TEST-GRADE-001",
    status: "ACTIVE",
    name: "Senior",
    rank: 7,
    // Synthetic test values (H9: test data is labeled TEST). Minor
    // units, never a statutory figure.
    salaryBandMin: 5000000,
    salaryBandMax: 9000000,
    createdAt: ORG_STRUCTURE_TEST_NOW,
    updatedAt: ORG_STRUCTURE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

/** Minimal employee row for org-chart / reference tests (mirrors makeEmployeeRow). */
export function makeOrgEmployeeRow(
  overrides: Partial<HrEmployee> = {}
): HrEmployee {
  return {
    id: "employee-1",
    orgId: "org-1",
    code: "HR-EMP-000001",
    status: "ACTIVE",
    firstNameEn: "Ada",
    lastNameEn: "Lovelace",
    firstNameAr: "أدا",
    lastNameAr: "لوفليس",
    nationalId: "TEST-NATIONAL-ID-0001",
    birthDate: "1998-01-01",
    hireDate: "2026-01-01",
    terminationDate: null,
    departmentId: null,
    positionId: null,
    branchId: null,
    managerId: null,
    userId: null,
    partyId: null,
    createdAt: ORG_STRUCTURE_TEST_NOW,
    updatedAt: ORG_STRUCTURE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

const optionNameOf = (row: { nameEn?: string; titleEn?: string; name?: string }): string =>
  row.nameEn ?? row.titleEn ?? row.name ?? ""

/**
 * In-memory OrgStructureRepository for unit tests: org-scoped,
 * soft-delete aware; list/options filtering and ordering mirror the
 * Drizzle repository. Employee rows are held alongside so the R2
 * reference checks, vacancy counts and the org chart behave like the
 * real repository.
 */
export function createFakeOrgStructureRepository(
  initial: {
    departments?: HrDepartment[]
    positions?: HrPosition[]
    branches?: HrBranch[]
    grades?: HrGrade[]
    employees?: HrEmployee[]
  } = {}
): OrgStructureRepository & {
  departments: Map<string, HrDepartment>
  positions: Map<string, HrPosition>
  branches: Map<string, HrBranch>
  grades: Map<string, HrGrade>
  employees: Map<string, HrEmployee>
} {
  const departments = new Map<string, HrDepartment>(
    (initial.departments ?? []).map((r) => [r.id, { ...r }])
  )
  const positions = new Map<string, HrPosition>(
    (initial.positions ?? []).map((r) => [r.id, { ...r }])
  )
  const branches = new Map<string, HrBranch>(
    (initial.branches ?? []).map((r) => [r.id, { ...r }])
  )
  const grades = new Map<string, HrGrade>(
    (initial.grades ?? []).map((r) => [r.id, { ...r }])
  )
  const employees = new Map<string, HrEmployee>(
    (initial.employees ?? []).map((r) => [r.id, { ...r }])
  )
  let seq = 1

  const aliveDept = (orgId: string) =>
    [...departments.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const alivePos = (orgId: string) =>
    [...positions.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveBranch = (orgId: string) =>
    [...branches.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveGrade = (orgId: string) =>
    [...grades.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveEmp = (orgId: string) =>
    [...employees.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const matchesSearch = (
    row: {
      code: string
      nameEn?: string
      nameAr?: string
      nameTranslations?: Record<string, string>
      titleEn?: string
      titleAr?: string
      name?: string
    },
    q: string | undefined
  ): boolean => {
    if (!q) return true
    const needle = q.toLowerCase()
    return [
      row.code,
      row.nameEn,
      // Resolved Arabic name (#1946 pilot): map first, legacy mirror
      // as the fallback, mirroring the Drizzle search expression.
      row.nameTranslations?.ar ?? row.nameAr,
      row.titleEn,
      row.titleAr,
      row.name,
    ].some((v) => v?.toLowerCase().includes(needle))
  }

  type SearchableRow = {
    id: string
    code: string
    nameEn?: string
    nameAr?: string
    nameTranslations?: Record<string, string>
    titleEn?: string
    titleAr?: string
    name?: string
  }

  const optionsPage = (
    rows: SearchableRow[],
    nameOf: (r: SearchableRow) => string,
    filters: OrgStructureOptionsFilters,
    sortOf: (r: SearchableRow) => string = nameOf
  ): OrgStructureOptionRow[] => {
    const sorted = rows
      .filter((r) => matchesSearch(r, filters.search))
      .map((r) => ({
        id: r.id,
        name: nameOf(r),
        sortKey: sortOf(r).toLowerCase(),
      }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.id.localeCompare(b.id))
    const after = filters.after
    const windowed = after
      ? sorted.filter(
          (r) =>
            r.sortKey > after.name ||
            (r.sortKey === after.name && r.id > after.id)
        )
      : sorted
    return windowed.slice(0, filters.limit)
  }

  const repo: OrgStructureRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    /* ---------------------------------------------------------- department */

    async insertDepartment(
      orgId: string,
      values: Omit<NewHrDepartment, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrDepartment> {
      const row: HrDepartment = {
        id: `department-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "ACTIVE",
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        nameTranslations: values.nameTranslations ?? {},
        parentId: values.parentId ?? null,
        headEmployeeId: values.headEmployeeId ?? null,
        createdAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      departments.set(row.id, row)
      return { ...row }
    },

    async findDepartmentById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrDepartment | null> {
      const row = departments.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findDepartmentByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrDepartment | null> {
      const row = aliveDept(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listDepartments(
      orgId: string,
      filters: DepartmentListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrDepartment[]; total: number }> {
      const filtered = aliveDept(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !filters.parentId || r.parentId === filters.parentId)
        .filter((r) => matchesSearch(r, filters.search))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listDepartmentOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      _tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      return optionsPage(
        aliveDept(orgId),
        (r) => optionNameOf(r),
        filters,
        // Sort on the resolved Arabic name (#1946 pilot), mirroring
        // lower(coalesce(name_translations->>'ar', name_en)).
        (r) => r.nameTranslations?.ar ?? r.nameEn ?? ""
      )
    },

    async updateDepartment(
      orgId: string,
      id: string,
      patch: DepartmentPatch,
      _tx?: Tx
    ): Promise<HrDepartment | null> {
      const row = departments.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const { nameTranslations, ...rest } = patch
      const updated: HrDepartment = {
        ...row,
        ...rest,
        // Mirror the real repository: the patch merges into the map,
        // it never replaces it (#1946 pilot).
        nameTranslations: {
          ...row.nameTranslations,
          ...(nameTranslations ?? {}),
        },
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      departments.set(id, updated)
      return { ...updated }
    },

    async softDeleteDepartment(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrDepartment | null> {
      const row = departments.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrDepartment = {
        ...row,
        deletedAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      departments.set(id, updated)
      return { ...updated }
    },

    async findChildDepartments(
      orgId: string,
      parentIds: string[],
      _tx?: Tx
    ): Promise<HrDepartment[]> {
      return aliveDept(orgId)
        .filter((r) => r.parentId !== null && parentIds.includes(r.parentId))
        .sort(
          (a, b) =>
            (a.nameTranslations.ar ?? a.nameEn).localeCompare(
              b.nameTranslations.ar ?? b.nameEn
            ) || a.id.localeCompare(b.id)
        )
        .map((r) => ({ ...r }))
    },

    async findRootDepartments(orgId: string, _tx?: Tx): Promise<HrDepartment[]> {
      return aliveDept(orgId)
        .filter((r) => r.parentId === null)
        .sort(
          (a, b) =>
            (a.nameTranslations.ar ?? a.nameEn).localeCompare(
              b.nameTranslations.ar ?? b.nameEn
            ) || a.id.localeCompare(b.id)
        )
        .map((r) => ({ ...r }))
    },

    async countEmployeesByDepartment(
      orgId: string,
      departmentId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveEmp(orgId).filter((r) => r.departmentId === departmentId)
        .length
    },

    async countPositionsByDepartment(
      orgId: string,
      departmentId: string,
      _tx?: Tx
    ): Promise<number> {
      return alivePos(orgId).filter((r) => r.departmentId === departmentId)
        .length
    },

    async countChildDepartments(
      orgId: string,
      departmentId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveDept(orgId).filter((r) => r.parentId === departmentId).length
    },

    /* ------------------------------------------------------------ position */

    async insertPosition(
      orgId: string,
      values: Omit<NewHrPosition, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrPosition> {
      const row: HrPosition = {
        id: `position-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "ACTIVE",
        titleEn: values.titleEn,
        titleAr: values.titleAr,
        departmentId: values.departmentId ?? null,
        gradeId: values.gradeId ?? null,
        headcountPlanned: values.headcountPlanned ?? null,
        createdAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      positions.set(row.id, row)
      return { ...row }
    },

    async findPositionById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrPosition | null> {
      const row = positions.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findPositionByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrPosition | null> {
      const row = alivePos(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listPositions(
      orgId: string,
      filters: PositionListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrPosition[]; total: number }> {
      const filtered = alivePos(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) => !filters.departmentId || r.departmentId === filters.departmentId
        )
        .filter((r) => !filters.gradeId || r.gradeId === filters.gradeId)
        .filter((r) => matchesSearch(r, filters.search))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listPositionOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      _tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      return optionsPage(alivePos(orgId), (r) => optionNameOf(r), filters)
    },

    async updatePosition(
      orgId: string,
      id: string,
      patch: PositionPatch,
      _tx?: Tx
    ): Promise<HrPosition | null> {
      const row = positions.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrPosition = {
        ...row,
        ...patch,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      positions.set(id, updated)
      return { ...updated }
    },

    async softDeletePosition(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrPosition | null> {
      const row = positions.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrPosition = {
        ...row,
        deletedAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      positions.set(id, updated)
      return { ...updated }
    },

    async countEmployeesByPosition(
      orgId: string,
      positionId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveEmp(orgId).filter((r) => r.positionId === positionId).length
    },

    async countActiveEmployeesByPositionIds(
      orgId: string,
      positionIds: string[],
      _tx?: Tx
    ): Promise<Map<string, number>> {
      const counts = new Map<string, number>()
      for (const e of aliveEmp(orgId)) {
        if (e.status !== "ACTIVE") continue
        if (e.positionId === null || !positionIds.includes(e.positionId)) continue
        counts.set(e.positionId, (counts.get(e.positionId) ?? 0) + 1)
      }
      return counts
    },

    /* ------------------------------------------------------------ branch */

    async insertBranch(
      orgId: string,
      values: Omit<NewHrBranch, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrBranch> {
      const row: HrBranch = {
        id: `branch-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "ACTIVE",
        name: values.name,
        address: values.address ?? null,
        createdAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      branches.set(row.id, row)
      return { ...row }
    },

    async findBranchById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrBranch | null> {
      const row = branches.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findBranchByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrBranch | null> {
      const row = aliveBranch(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listBranches(
      orgId: string,
      filters: BranchListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrBranch[]; total: number }> {
      const filtered = aliveBranch(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => matchesSearch(r, filters.search))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listBranchOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      _tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      return optionsPage(aliveBranch(orgId), (r) => optionNameOf(r), filters)
    },

    async updateBranch(
      orgId: string,
      id: string,
      patch: BranchPatch,
      _tx?: Tx
    ): Promise<HrBranch | null> {
      const row = branches.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrBranch = {
        ...row,
        ...patch,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      branches.set(id, updated)
      return { ...updated }
    },

    async softDeleteBranch(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrBranch | null> {
      const row = branches.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrBranch = {
        ...row,
        deletedAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      branches.set(id, updated)
      return { ...updated }
    },

    /* ------------------------------------------------------------ grade */

    async insertGrade(
      orgId: string,
      values: Omit<NewHrGrade, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrGrade> {
      const row: HrGrade = {
        id: `grade-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "ACTIVE",
        name: values.name,
        rank: values.rank,
        salaryBandMin: values.salaryBandMin ?? null,
        salaryBandMax: values.salaryBandMax ?? null,
        createdAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      grades.set(row.id, row)
      return { ...row }
    },

    async findGradeById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrGrade | null> {
      const row = grades.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findGradeByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrGrade | null> {
      const row = aliveGrade(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listGrades(
      orgId: string,
      filters: GradeListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrGrade[]; total: number }> {
      const filtered = aliveGrade(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => matchesSearch(r, filters.search))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listGradeOptions(
      orgId: string,
      filters: OrgStructureOptionsFilters,
      _tx?: Tx
    ): Promise<OrgStructureOptionRow[]> {
      return optionsPage(aliveGrade(orgId), (r) => optionNameOf(r), filters)
    },

    async updateGrade(
      orgId: string,
      id: string,
      patch: GradePatch,
      _tx?: Tx
    ): Promise<HrGrade | null> {
      const row = grades.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrGrade = {
        ...row,
        ...patch,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      grades.set(id, updated)
      return { ...updated }
    },

    async softDeleteGrade(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrGrade | null> {
      const row = grades.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrGrade = {
        ...row,
        deletedAt: ORG_STRUCTURE_TEST_NOW,
        updatedAt: ORG_STRUCTURE_TEST_NOW,
      }
      grades.set(id, updated)
      return { ...updated }
    },

    async countPositionsByGrade(
      orgId: string,
      gradeId: string,
      _tx?: Tx
    ): Promise<number> {
      return alivePos(orgId).filter((r) => r.gradeId === gradeId).length
    },

    /* ------------------------------------------------------------ employees (read-only) */

    async findEmployeeById(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrEmployee | null> {
      const row = employees.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findEmployeesByIds(
      orgId: string,
      ids: string[],
      _tx?: Tx
    ): Promise<HrEmployee[]> {
      return aliveEmp(orgId)
        .filter((r) => ids.includes(r.id))
        .map((r) => ({ ...r }))
    },

    async findEmployeesByDepartmentIds(
      orgId: string,
      departmentIds: string[],
      _tx?: Tx
    ): Promise<HrEmployee[]> {
      return aliveEmp(orgId)
        .filter(
          (r) =>
            r.departmentId !== null && departmentIds.includes(r.departmentId)
        )
        .sort(
          (a, b) =>
            a.firstNameEn.localeCompare(b.firstNameEn) ||
            a.id.localeCompare(b.id)
        )
        .map((r) => ({ ...r }))
    },

    async findEmployeesWithoutDepartment(
      orgId: string,
      _tx?: Tx
    ): Promise<HrEmployee[]> {
      return aliveEmp(orgId)
        .filter((r) => r.departmentId === null)
        .sort(
          (a, b) =>
            a.firstNameEn.localeCompare(b.firstNameEn) ||
            a.id.localeCompare(b.id)
        )
        .map((r) => ({ ...r }))
    },

    async findPositionsByIds(
      orgId: string,
      positionIds: string[],
      _tx?: Tx
    ): Promise<HrPosition[]> {
      return alivePos(orgId)
        .filter((r) => positionIds.includes(r.id))
        .map((r) => ({ ...r }))
    },

    /* ------------------------------------------------- HR reports (#476) */

    async findDepartmentNames(
      orgId: string,
      departmentIds: readonly string[],
      _tx?: Tx
    ): Promise<Map<string, string>> {
      if (departmentIds.length === 0) return new Map()
      return new Map(
        aliveDept(orgId)
          .filter((r) => departmentIds.includes(r.id))
          .map((r) => [r.id, r.nameEn] as const)
      )
    },

    async findBranchNames(
      orgId: string,
      branchIds: readonly string[],
      _tx?: Tx
    ): Promise<Map<string, string>> {
      if (branchIds.length === 0) return new Map()
      return new Map(
        aliveBranch(orgId)
          .filter((r) => branchIds.includes(r.id))
          .map((r) => [r.id, r.name] as const)
      )
    },
  }

  return { ...repo, departments, positions, branches, grades, employees }
}

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  /** Every successful call with its options, for `required`-mode assertions. */
  readonly calls: { entry: ActivityLogEntry; opts?: ActivityLogOptions }[] = []
  /**
   * Set to make the next `required` call throw once, recording nothing
   * (sensitive-read audit failure, D-SEC-3). Best-effort state-change
   * entries never throw, mirroring the production port, whose
   * best-effort mode swallows write failures.
   */
  failNext = false
  async log(entry: ActivityLogEntry, opts?: ActivityLogOptions): Promise<void> {
    if (this.failNext && opts?.required) {
      this.failNext = false
      throw new Error("FakeActivityLog: failNext")
    }
    this.entries.push(entry)
    this.calls.push({ entry, opts })
  }
}

/**
 * Per-key permission fake (employee precedent: per-key control because
 * `get` checks `read_sensitive:hr-grade` independently of
 * `read:hr-grade`). With no denied keys, every check passes.
 * `deny("read_sensitive:hr-grade")` models an actor without the
 * sensitive grant.
 */
export class FakePermissionChecker implements PermissionChecker {
  private _denied = new Set<string>()
  checks: { key: string; orgId?: string; resourceId?: string }[] = []
  deny(key: string) {
    this._denied.add(key)
  }
  allow(key: string) {
    this._denied.delete(key)
  }
  setAllow(allow: boolean) {
    if (allow) this._denied.clear()
    else this._denied.add("*")
  }
  async check(
    _subject: { userId: string },
    key: Parameters<PermissionChecker["check"]>[1],
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    if (this._denied.has("*")) return false
    return !this._denied.has(key)
  }
}

export class FakeModuleGate implements ModuleGate {
  private _states: Record<string, string>
  constructor(states: Record<string, string> = { hr_core: "enabled" }) {
    this._states = states
  }
  setState(module: string, state: string) {
    this._states[module] = state
  }
  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<string, "enabled">>> {
    return this._states as Partial<Record<string, "enabled">>
  }
}

/**
 * Fake scope resolver (D-EMP-8). Defaults to "all" with no linked
 * employee row; tests set a scope + employeeId to exercise
 * "own" / "direct-reports" on the org chart.
 */
export class FakeScopeResolver implements ScopeResolver {
  private _scope: OrgStructureScope = "all"
  private _employeeId: string | null = null
  setScope(scope: OrgStructureScope, employeeId: string | null = null) {
    this._scope = scope
    this._employeeId = employeeId
  }
  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{ scope: OrgStructureScope; employeeId: string | null }> {
    return { scope: this._scope, employeeId: this._employeeId }
  }
}
