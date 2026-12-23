import { fail, ok, type Result } from "@avuny/utils"
import type { JournalEntryDto, PostBusinessEventInput } from "@avuny/contracts"
import type {
  HrAdvance,
  HrEmployee,
  HrExpenseCategory,
  HrExpenseClaim,
  HrExpenseClaimLine,
  HrLoan,
  HrLoanInstallment,
  NewHrAdvance,
  NewHrExpenseCategory,
  NewHrExpenseClaim,
  NewHrExpenseClaimLine,
  NewHrLoan,
  NewHrLoanInstallment,
  Tx,
} from "@avuny/db"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import type {
  ExpenseAdvanceListFilters,
  ExpenseAdvancePatch,
  ExpenseCategoryListFilters,
  ExpenseCategoryPatch,
  ExpenseClaimListFilters,
  ExpenseClaimPatch,
  ExpenseLoanInstallmentListFilters,
  ExpenseLoanInstallmentPatch,
  ExpenseLoanListFilters,
  ExpenseLoanPatch,
  ExpensesRepository,
} from "./expenses.repository.js"
import type {
  AccountingPort,
  ActivityLog,
  ActivityLogEntry,
  ExpensesScope,
  ModuleGate,
  PermissionChecker,
  ScopeResolver,
} from "./expenses.types.js"

export const EXPENSES_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeExpenseCategoryRow(
  overrides: Partial<HrExpenseCategory> = {}
): HrExpenseCategory {
  return {
    id: "expense-category-1",
    orgId: "org-1",
    code: "TRAVEL",
    status: "ACTIVE",
    nameEn: "Travel",
    nameAr: "سفر",
    descriptionEn: null,
    descriptionAr: null,
    expenseMappingKey: "GENERAL_EXPENSES",
    requiresReceipt: true,
    approvalThresholdMinor: null,
    createdAt: EXPENSES_TEST_NOW,
    updatedAt: EXPENSES_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeExpenseClaimRow(
  overrides: Partial<HrExpenseClaim> = {}
): HrExpenseClaim {
  return {
    id: "expense-claim-1",
    orgId: "org-1",
    employeeId: "employee-1",
    currency: "USD",
    totalAmountMinor: 15000,
    status: "DRAFT",
    note: null,
    requestedBy: "actor-1",
    decidedBy: null,
    decisionNote: null,
    decidedAt: null,
    reimbursedAt: null,
    reimbursementMethod: null,
    createdAt: EXPENSES_TEST_NOW,
    updatedAt: EXPENSES_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeExpenseClaimLineRow(
  overrides: Partial<HrExpenseClaimLine> = {}
): HrExpenseClaimLine {
  return {
    id: "expense-claim-line-1",
    orgId: "org-1",
    claimId: "expense-claim-1",
    expenseCategoryId: "expense-category-1",
    expenseDate: "2026-01-05",
    description: "Taxi to the airport",
    amountMinor: 15000,
    createdAt: EXPENSES_TEST_NOW,
    updatedAt: EXPENSES_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeExpenseAdvanceRow(
  overrides: Partial<HrAdvance> = {}
): HrAdvance {
  return {
    id: "expense-advance-1",
    orgId: "org-1",
    employeeId: "employee-1",
    amountMinor: 50000,
    settledAmountMinor: 0,
    currency: "USD",
    purpose: "Conference travel float",
    status: "DRAFT",
    requestedBy: "actor-1",
    decidedBy: null,
    decisionNote: null,
    decidedAt: null,
    givenAt: null,
    settledAt: null,
    createdAt: EXPENSES_TEST_NOW,
    updatedAt: EXPENSES_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeExpenseLoanRow(overrides: Partial<HrLoan> = {}): HrLoan {
  return {
    id: "expense-loan-1",
    orgId: "org-1",
    employeeId: "employee-1",
    principalMinor: 120000,
    installmentCount: 3,
    currency: "USD",
    purpose: "Emergency loan",
    firstDueDate: "2026-02-01",
    status: "DRAFT",
    requestedBy: "actor-1",
    decidedBy: null,
    decisionNote: null,
    decidedAt: null,
    disbursedAt: null,
    createdAt: EXPENSES_TEST_NOW,
    updatedAt: EXPENSES_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeExpenseLoanInstallmentRow(
  overrides: Partial<HrLoanInstallment> = {}
): HrLoanInstallment {
  return {
    id: "expense-loan-installment-1",
    orgId: "org-1",
    loanId: "expense-loan-1",
    sequence: 1,
    dueDate: "2026-02-01",
    amountMinor: 40000,
    status: "PENDING",
    paidAt: null,
    payrollRunId: null,
    createdAt: EXPENSES_TEST_NOW,
    updatedAt: EXPENSES_TEST_NOW,
    ...overrides,
  }
}

export function makeEmployeeRow(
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
    createdAt: EXPENSES_TEST_NOW,
    updatedAt: EXPENSES_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

type Initial = {
  categories?: HrExpenseCategory[]
  claims?: HrExpenseClaim[]
  lines?: HrExpenseClaimLine[]
  advances?: HrAdvance[]
  loans?: HrLoan[]
  installments?: HrLoanInstallment[]
  employees?: HrEmployee[]
}

/**
 * In-memory ExpensesRepository for unit tests: org-scoped,
 * soft-delete aware; list filtering, ordering, keyset options and
 * the balance sums mirror the Drizzle repository.
 */
export function createFakeExpensesRepository(
  initial: Initial = {}
): ExpensesRepository & {
  categories: Map<string, HrExpenseCategory>
  claims: Map<string, HrExpenseClaim>
  lines: Map<string, HrExpenseClaimLine>
  advances: Map<string, HrAdvance>
  loans: Map<string, HrLoan>
  installments: Map<string, HrLoanInstallment>
  employees: Map<string, HrEmployee>
  timezone: string
  defaultCurrency: string
} {
  const categories = new Map<string, HrExpenseCategory>(
    (initial.categories ?? []).map((r) => [r.id, { ...r }])
  )
  const claims = new Map<string, HrExpenseClaim>(
    (initial.claims ?? []).map((r) => [r.id, { ...r }])
  )
  const lines = new Map<string, HrExpenseClaimLine>(
    (initial.lines ?? []).map((r) => [r.id, { ...r }])
  )
  const advances = new Map<string, HrAdvance>(
    (initial.advances ?? []).map((r) => [r.id, { ...r }])
  )
  const loans = new Map<string, HrLoan>(
    (initial.loans ?? []).map((r) => [r.id, { ...r }])
  )
  const installments = new Map<string, HrLoanInstallment>(
    (initial.installments ?? []).map((r) => [r.id, { ...r }])
  )
  const employees = new Map<string, HrEmployee>(
    (initial.employees ?? []).map((r) => [r.id, { ...r }])
  )
  let seq = 100
  // The org settings the fake reports.
  const state = { timezone: "UTC", defaultCurrency: "USD" }

  const aliveCategories = (orgId: string) =>
    [...categories.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveClaims = (orgId: string) =>
    [...claims.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveLines = (orgId: string) =>
    [...lines.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)
  const aliveAdvances = (orgId: string) =>
    [...advances.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveLoans = (orgId: string) =>
    [...loans.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)
  const aliveInstallments = (orgId: string) =>
    [...installments.values()].filter((r) => r.orgId === orgId)
  const aliveEmployees = (orgId: string) =>
    [...employees.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const paginate = <T>(rows: T[], page: number, pageSize: number) => ({
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
  })

  const repo: ExpensesRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      // Simulate rollback (#963): snapshot every map before the
      // callback and restore it if the callback throws, mirroring
      // the real transaction. Returning a failure value commits,
      // exactly as in production.
      const snapshot = {
        categories: new Map([...categories].map(([k, v]) => [k, { ...v }])),
        claims: new Map([...claims].map(([k, v]) => [k, { ...v }])),
        lines: new Map([...lines].map(([k, v]) => [k, { ...v }])),
        advances: new Map([...advances].map(([k, v]) => [k, { ...v }])),
        loans: new Map([...loans].map(([k, v]) => [k, { ...v }])),
        installments: new Map([...installments].map(([k, v]) => [k, { ...v }])),
        employees: new Map([...employees].map(([k, v]) => [k, { ...v }])),
        seq,
      }
      try {
        return await fn({} as Tx)
      } catch (err) {
        const restore = <V>(map: Map<string, V>, saved: Map<string, V>) => {
          map.clear()
          for (const [k, v] of saved) map.set(k, v)
        }
        restore(categories, snapshot.categories)
        restore(claims, snapshot.claims)
        restore(lines, snapshot.lines)
        restore(advances, snapshot.advances)
        restore(loans, snapshot.loans)
        restore(installments, snapshot.installments)
        restore(employees, snapshot.employees)
        seq = snapshot.seq
        throw err
      }
    },

    async getOrgSettings(
      _orgId: string,
      _tx?: Tx
    ): Promise<{ defaultCurrency: string; timezone: string } | null> {
      return {
        defaultCurrency: state.defaultCurrency,
        timezone: state.timezone,
      }
    },

    async findEmployeeById(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrEmployee | null> {
      const row = employees.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findDirectReportIds(
      orgId: string,
      managerEmployeeId: string,
      _tx?: Tx
    ): Promise<string[]> {
      return [...employees.values()]
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.deletedAt === null &&
            r.managerId === managerEmployeeId
        )
        .map((r) => r.id)
    },

    async insertExpenseCategory(
      orgId: string,
      values: Omit<NewHrExpenseCategory, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrExpenseCategory> {
      const row: HrExpenseCategory = {
        id: `expense-category-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "DRAFT",
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        descriptionEn: values.descriptionEn ?? null,
        descriptionAr: values.descriptionAr ?? null,
        expenseMappingKey: values.expenseMappingKey ?? null,
        requiresReceipt: values.requiresReceipt ?? false,
        approvalThresholdMinor: values.approvalThresholdMinor ?? null,
        createdAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      categories.set(row.id, row)
      return { ...row }
    },

    async findExpenseCategoryById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrExpenseCategory | null> {
      const row = categories.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findExpenseCategoryByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrExpenseCategory | null> {
      const row = aliveCategories(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listExpenseCategories(
      orgId: string,
      filters: ExpenseCategoryListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrExpenseCategory[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = aliveCategories(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !q ||
            [r.code, r.nameEn, r.nameAr].some((v) =>
              v.toLowerCase().includes(q)
            )
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(
        filtered.map((r) => ({ ...r })),
        filters.page,
        filters.pageSize
      )
    },

    async listExpenseCategoryOptions(
      orgId: string,
      f: {
        search?: string
        after: { name: string; id: string } | null
        status: string
        limit: number
      },
      _tx?: Tx
    ): Promise<Array<{ id: string; name: string }>> {
      const q = f.search?.toLowerCase()
      return aliveCategories(orgId)
        .filter((r) => r.status === f.status)
        .filter(
          (r) =>
            !q || [r.nameEn, r.nameAr].some((v) => v.toLowerCase().includes(q))
        )
        .filter(
          (r) =>
            !f.after ||
            r.nameEn > f.after.name ||
            (r.nameEn === f.after.name && r.id > f.after.id)
        )
        .sort(
          (a, b) => a.nameEn.localeCompare(b.nameEn) || a.id.localeCompare(b.id)
        )
        .slice(0, f.limit)
        .map((r) => ({ id: r.id, name: r.nameEn }))
    },

    async listExpenseLoanOptions(
      orgId: string,
      f: {
        search?: string
        after: { createdAt: string; id: string } | null
        status?: string
        limit: number
      }
    ): Promise<Array<{ id: string; name: string; createdAt: Date }>> {
      const q = f.search?.toLowerCase()
      const employeeName = (employeeId: string) => {
        const e = employees.get(employeeId)
        return e ? `${e.lastNameEn} ${e.firstNameEn}` : ""
      }
      return aliveLoans(orgId)
        .filter((r) => !f.status || r.status === f.status)
        .filter((r) => {
          if (!q) return true
          return [
            employeeName(r.employeeId),
            r.purpose,
          ].some((v) => v.toLowerCase().includes(q))
        })
        .map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          name: `${employeeName(r.employeeId)} — ${(r.principalMinor / 100).toFixed(2)} ${r.currency} — ${r.firstDueDate}`,
        }))
        .filter((r) => {
          if (!f.after) return true
          const after = new Date(f.after.createdAt)
          return (
            r.createdAt < after ||
            (r.createdAt.getTime() === after.getTime() && r.id < f.after.id)
          )
        })
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
        .slice(0, f.limit)
        .map(({ id, name, createdAt }) => ({ id, name, createdAt }))
    },

    async listExpenseAdvanceOptions(
      orgId: string,
      f: {
        search?: string
        after: { createdAt: string; id: string } | null
        status?: string
        limit: number
      }
    ): Promise<Array<{ id: string; name: string; createdAt: Date }>> {
      const q = f.search?.toLowerCase()
      const employeeName = (employeeId: string) => {
        const e = employees.get(employeeId)
        return e ? `${e.lastNameEn} ${e.firstNameEn}` : ""
      }
      return aliveAdvances(orgId)
        .filter((r) => !f.status || r.status === f.status)
        .filter((r) => {
          if (!q) return true
          return [employeeName(r.employeeId), r.purpose].some((v) =>
            v.toLowerCase().includes(q)
          )
        })
        .map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          name: `${employeeName(r.employeeId)} — ${(r.amountMinor / 100).toFixed(2)} ${r.currency} — ${r.createdAt.toISOString().slice(0, 10)}`,
        }))
        .filter((r) => {
          if (!f.after) return true
          const after = new Date(f.after.createdAt)
          return (
            r.createdAt < after ||
            (r.createdAt.getTime() === after.getTime() && r.id < f.after.id)
          )
        })
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
        .slice(0, f.limit)
    },

    async updateExpenseCategory(
      orgId: string,
      id: string,
      patch: ExpenseCategoryPatch,
      _tx?: Tx
    ): Promise<HrExpenseCategory | null> {
      const row = categories.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrExpenseCategory = {
        ...row,
        ...patch,
        updatedAt: EXPENSES_TEST_NOW,
      }
      categories.set(id, updated)
      return { ...updated }
    },

    async softDeleteExpenseCategory(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrExpenseCategory | null> {
      const row = categories.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrExpenseCategory = {
        ...row,
        deletedAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
      }
      categories.set(id, updated)
      return { ...updated }
    },

    async countClaimLinesForCategory(
      orgId: string,
      categoryId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveLines(orgId).filter((r) => r.expenseCategoryId === categoryId)
        .length
    },

    async insertExpenseClaim(
      orgId: string,
      values: Omit<NewHrExpenseClaim, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrExpenseClaim> {
      const row: HrExpenseClaim = {
        id: `expense-claim-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        currency: values.currency,
        totalAmountMinor: values.totalAmountMinor,
        status: values.status ?? "DRAFT",
        note: values.note ?? null,
        requestedBy: values.requestedBy,
        decidedBy: values.decidedBy ?? null,
        decisionNote: values.decisionNote ?? null,
        decidedAt: values.decidedAt ?? null,
        reimbursedAt: values.reimbursedAt ?? null,
        reimbursementMethod: values.reimbursementMethod ?? null,
        createdAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      claims.set(row.id, row)
      return { ...row }
    },

    async insertExpenseClaimLines(
      orgId: string,
      claimId: string,
      inputLines: Array<
        Omit<NewHrExpenseClaimLine, "id" | "orgId" | "claimId">
      >,
      _tx?: Tx
    ): Promise<HrExpenseClaimLine[]> {
      const inserted: HrExpenseClaimLine[] = inputLines.map((line) => {
        const row: HrExpenseClaimLine = {
          id: `expense-claim-line-${seq++}`,
          orgId,
          claimId,
          expenseCategoryId: line.expenseCategoryId,
          expenseDate: line.expenseDate,
          description: line.description,
          amountMinor: line.amountMinor,
          createdAt: EXPENSES_TEST_NOW,
          updatedAt: EXPENSES_TEST_NOW,
          deletedAt: line.deletedAt ?? null,
        }
        lines.set(row.id, row)
        return { ...row }
      })
      return inserted
    },

    async findExpenseClaimById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrExpenseClaim | null> {
      const row = claims.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async listExpenseClaims(
      orgId: string,
      filters: ExpenseClaimListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrExpenseClaim[]; total: number }> {
      const filtered = aliveClaims(orgId)
        .filter(
          (r) => !filters.employeeId || r.employeeId === filters.employeeId
        )
        .filter(
          (r) =>
            !filters.employeeIds || filters.employeeIds.includes(r.employeeId)
        )
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => {
          if (
            !filters.categoryId &&
            !filters.expenseDateFrom &&
            !filters.expenseDateTo
          )
            return true
          return aliveLines(orgId).some(
            (line) =>
              line.claimId === r.id &&
              (!filters.categoryId ||
                line.expenseCategoryId === filters.categoryId) &&
              (!filters.expenseDateFrom ||
                line.expenseDate >= filters.expenseDateFrom) &&
              (!filters.expenseDateTo ||
                line.expenseDate <= filters.expenseDateTo)
          )
        })
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(
        filtered.map((r) => ({ ...r })),
        filters.page,
        filters.pageSize
      )
    },

    async updateExpenseClaim(
      orgId: string,
      id: string,
      patch: ExpenseClaimPatch,
      _tx?: Tx
    ): Promise<HrExpenseClaim | null> {
      const row = claims.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrExpenseClaim = {
        ...row,
        ...patch,
        updatedAt: EXPENSES_TEST_NOW,
      }
      claims.set(id, updated)
      return { ...updated }
    },

    async softDeleteExpenseClaim(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrExpenseClaim | null> {
      const row = claims.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrExpenseClaim = {
        ...row,
        deletedAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
      }
      claims.set(id, updated)
      return { ...updated }
    },

    async softDeleteExpenseClaimLinesForClaim(
      orgId: string,
      claimId: string,
      _tx?: Tx
    ): Promise<void> {
      for (const line of aliveLines(orgId)) {
        if (line.claimId !== claimId) continue
        lines.set(line.id, {
          ...line,
          deletedAt: EXPENSES_TEST_NOW,
          updatedAt: EXPENSES_TEST_NOW,
        })
      }
    },

    async listExpenseClaimLines(
      orgId: string,
      claimId: string,
      _tx?: Tx
    ): Promise<HrExpenseClaimLine[]> {
      return aliveLines(orgId)
        .filter((r) => r.claimId === claimId)
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id)
        )
        .map((r) => ({ ...r }))
    },

    async listExpenseClaimLinesByClaimIds(
      orgId: string,
      claimIds: string[],
      _tx?: Tx
    ): Promise<HrExpenseClaimLine[]> {
      if (claimIds.length === 0) return []
      return aliveLines(orgId)
        .filter((r) => claimIds.includes(r.claimId))
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id)
        )
        .map((r) => ({ ...r }))
    },

    async countDraftClaims(orgId: string, _tx?: Tx): Promise<number> {
      return aliveClaims(orgId).filter((r) => r.status === "DRAFT").length
    },

    async countSubmittedClaims(orgId: string, _tx?: Tx): Promise<number> {
      return aliveClaims(orgId).filter((r) => r.status === "SUBMITTED").length
    },

    async sumOpenClaimsForEmployee(
      orgId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<string> {
      let total = 0n
      for (const row of aliveClaims(orgId)) {
        if (row.employeeId !== employeeId) continue
        if (!["DRAFT", "SUBMITTED", "APPROVED"].includes(row.status)) continue
        total += BigInt(row.totalAmountMinor)
      }
      return total.toString()
    },

    async sumApprovedUnreimbursedForEmployee(
      orgId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<string> {
      let total = 0n
      for (const row of aliveClaims(orgId)) {
        if (row.employeeId !== employeeId || row.status !== "APPROVED") continue
        total += BigInt(row.totalAmountMinor)
      }
      return total.toString()
    },

    async insertExpenseAdvance(
      orgId: string,
      values: Omit<NewHrAdvance, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrAdvance> {
      const row: HrAdvance = {
        id: `expense-advance-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        amountMinor: values.amountMinor,
        settledAmountMinor: values.settledAmountMinor ?? 0,
        currency: values.currency,
        purpose: values.purpose,
        status: values.status ?? "DRAFT",
        requestedBy: values.requestedBy,
        decidedBy: values.decidedBy ?? null,
        decisionNote: values.decisionNote ?? null,
        decidedAt: values.decidedAt ?? null,
        givenAt: values.givenAt ?? null,
        settledAt: values.settledAt ?? null,
        createdAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      advances.set(row.id, row)
      return { ...row }
    },

    async findExpenseAdvanceById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrAdvance | null> {
      const row = advances.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async listExpenseAdvances(
      orgId: string,
      filters: ExpenseAdvanceListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrAdvance[]; total: number }> {
      const filtered = aliveAdvances(orgId)
        .filter(
          (r) => !filters.employeeId || r.employeeId === filters.employeeId
        )
        .filter(
          (r) =>
            !filters.employeeIds || filters.employeeIds.includes(r.employeeId)
        )
        .filter((r) => !filters.status || r.status === filters.status)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(
        filtered.map((r) => ({ ...r })),
        filters.page,
        filters.pageSize
      )
    },

    async updateExpenseAdvance(
      orgId: string,
      id: string,
      patch: ExpenseAdvancePatch,
      _tx?: Tx
    ): Promise<HrAdvance | null> {
      const row = advances.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrAdvance = {
        ...row,
        ...patch,
        updatedAt: EXPENSES_TEST_NOW,
      }
      advances.set(id, updated)
      return { ...updated }
    },

    async softDeleteExpenseAdvance(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrAdvance | null> {
      const row = advances.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrAdvance = {
        ...row,
        deletedAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
      }
      advances.set(id, updated)
      return { ...updated }
    },

    async countDraftAdvances(orgId: string, _tx?: Tx): Promise<number> {
      return aliveAdvances(orgId).filter((r) => r.status === "DRAFT").length
    },

    async countSubmittedAdvances(orgId: string, _tx?: Tx): Promise<number> {
      return aliveAdvances(orgId).filter((r) => r.status === "SUBMITTED").length
    },

    async sumOpenAdvancesForEmployee(
      orgId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<string> {
      let total = 0n
      for (const row of aliveAdvances(orgId)) {
        if (row.employeeId !== employeeId || row.status !== "GIVEN") continue
        total += BigInt(row.amountMinor) - BigInt(row.settledAmountMinor)
      }
      return total.toString()
    },

    async insertExpenseLoan(
      orgId: string,
      values: Omit<NewHrLoan, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrLoan> {
      const row: HrLoan = {
        id: `expense-loan-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        principalMinor: values.principalMinor,
        installmentCount: values.installmentCount,
        currency: values.currency,
        purpose: values.purpose,
        firstDueDate: values.firstDueDate,
        status: values.status ?? "DRAFT",
        requestedBy: values.requestedBy,
        decidedBy: values.decidedBy ?? null,
        decisionNote: values.decisionNote ?? null,
        decidedAt: values.decidedAt ?? null,
        disbursedAt: values.disbursedAt ?? null,
        createdAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      loans.set(row.id, row)
      return { ...row }
    },

    async findExpenseLoanById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrLoan | null> {
      const row = loans.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async listExpenseLoans(
      orgId: string,
      filters: ExpenseLoanListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrLoan[]; total: number }> {
      const filtered = aliveLoans(orgId)
        .filter(
          (r) => !filters.employeeId || r.employeeId === filters.employeeId
        )
        .filter(
          (r) =>
            !filters.employeeIds || filters.employeeIds.includes(r.employeeId)
        )
        .filter((r) => !filters.status || r.status === filters.status)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(
        filtered.map((r) => ({ ...r })),
        filters.page,
        filters.pageSize
      )
    },

    async updateExpenseLoan(
      orgId: string,
      id: string,
      patch: ExpenseLoanPatch,
      _tx?: Tx
    ): Promise<HrLoan | null> {
      const row = loans.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrLoan = {
        ...row,
        ...patch,
        updatedAt: EXPENSES_TEST_NOW,
      }
      loans.set(id, updated)
      return { ...updated }
    },

    async softDeleteExpenseLoan(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrLoan | null> {
      const row = loans.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrLoan = {
        ...row,
        deletedAt: EXPENSES_TEST_NOW,
        updatedAt: EXPENSES_TEST_NOW,
      }
      loans.set(id, updated)
      return { ...updated }
    },

    async countDraftLoans(orgId: string, _tx?: Tx): Promise<number> {
      return aliveLoans(orgId).filter((r) => r.status === "DRAFT").length
    },

    async countSubmittedLoans(orgId: string, _tx?: Tx): Promise<number> {
      return aliveLoans(orgId).filter((r) => r.status === "SUBMITTED").length
    },

    async sumOpenLoanOutstandingForEmployee(
      orgId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<string> {
      let principal = 0n
      for (const row of aliveLoans(orgId)) {
        if (row.employeeId !== employeeId || row.status !== "DISBURSED")
          continue
        principal += BigInt(row.principalMinor)
      }
      let paid = 0n
      for (const installment of aliveInstallments(orgId)) {
        const loan = loans.get(installment.loanId)
        if (!loan || loan.employeeId !== employeeId) continue
        if (loan.status !== "DISBURSED" || installment.status !== "PAID")
          continue
        paid += BigInt(installment.amountMinor)
      }
      return (principal - paid).toString()
    },

    async insertLoanInstallments(
      orgId: string,
      loanId: string,
      inputRows: Array<Omit<NewHrLoanInstallment, "id" | "orgId" | "loanId">>,
      _tx?: Tx
    ): Promise<HrLoanInstallment[]> {
      const inserted: HrLoanInstallment[] = inputRows.map((input) => {
        const row: HrLoanInstallment = {
          id: `expense-loan-installment-${seq++}`,
          orgId,
          loanId,
          sequence: input.sequence,
          dueDate: input.dueDate,
          amountMinor: input.amountMinor,
          status: input.status ?? "PENDING",
          paidAt: input.paidAt ?? null,
          payrollRunId: input.payrollRunId ?? null,
          createdAt: EXPENSES_TEST_NOW,
          updatedAt: EXPENSES_TEST_NOW,
        }
        installments.set(row.id, row)
        return { ...row }
      })
      return inserted
    },

    async findLoanInstallmentById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrLoanInstallment | null> {
      const row = installments.get(id)
      if (!row || row.orgId !== orgId) return null
      return { ...row }
    },

    async listLoanInstallments(
      orgId: string,
      loanId: string,
      filters: ExpenseLoanInstallmentListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrLoanInstallment[]; total: number }> {
      const filtered = aliveInstallments(orgId)
        .filter((r) => r.loanId === loanId)
        .filter((r) => !filters.status || r.status === filters.status)
        .sort((a, b) => a.sequence - b.sequence)
      return paginate(
        filtered.map((r) => ({ ...r })),
        filters.page,
        filters.pageSize
      )
    },

    async updateLoanInstallment(
      orgId: string,
      id: string,
      patch: ExpenseLoanInstallmentPatch,
      _tx?: Tx
    ): Promise<HrLoanInstallment | null> {
      const row = installments.get(id)
      if (!row || row.orgId !== orgId) return null
      const updated: HrLoanInstallment = {
        ...row,
        ...patch,
        updatedAt: EXPENSES_TEST_NOW,
      }
      installments.set(id, updated)
      return { ...updated }
    },

    async listAllLoanInstallments(
      orgId: string,
      loanId: string,
      _tx?: Tx
    ): Promise<HrLoanInstallment[]> {
      return aliveInstallments(orgId)
        .filter((r) => r.loanId === loanId)
        .sort((a, b) => a.sequence - b.sequence)
        .map((r) => ({ ...r }))
    },

    async listLoanInstallmentsByLoanIds(
      orgId: string,
      loanIds: string[],
      _tx?: Tx
    ): Promise<HrLoanInstallment[]> {
      if (loanIds.length === 0) return []
      return aliveInstallments(orgId)
        .filter((r) => loanIds.includes(r.loanId))
        .sort((a, b) => a.sequence - b.sequence)
        .map((r) => ({ ...r }))
    },
  }

  const fake = {
    ...repo,
    categories,
    claims,
    lines,
    advances,
    loans,
    installments,
    employees,
    get timezone() {
      return state.timezone
    },
    set timezone(value: string) {
      state.timezone = value
    },
    get defaultCurrency() {
      return state.defaultCurrency
    },
    set defaultCurrency(value: string) {
      state.defaultCurrency = value
    },
  }
  return fake
}

/**
 * Fake accounting port: records the posted events so tests can assert
 * the exact event, amount, mapping key and source id. `failWith`
 * simulates one accounting failure (mapping missing, period closed,
 * duplicate source); the failing call posts nothing.
 */
export class FakeAccountingPort implements AccountingPort {
  posted: PostBusinessEventInput[] = []
  private _failWith: string | null = null
  private _failMsg: string | null = null

  failWith(code: string | null, msg?: string) {
    this._failWith = code
    this._failMsg = msg ?? null
  }

  async postBusinessEvent(
    _actorId: string | null,
    _orgId: string,
    event: PostBusinessEventInput,
    _tx?: Tx
  ): Promise<Result<JournalEntryDto, any>> {
    if (this._failWith) {
      return fail({
        error: this._failWith,
        msg: this._failMsg ?? `Simulated accounting failure: ${this._failWith}`,
      })
    }
    this.posted.push(event)
    return ok({
      data: {
        id: `journal-entry-${this.posted.length}`,
      } as unknown as JournalEntryDto,
      msg: "Journal entry posted",
    })
  }
}

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push(entry)
  }
}

/**
 * Per-key permission fake (attendance precedent). With no denied keys,
 * every check passes. `deny("read_all:hr-expense-claim")` models an
 * actor without the all-scope grant, so the scope resolver decides.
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
  constructor(
    states: Record<string, string> = {
      hr_expenses: "enabled",
      hr_core: "enabled",
      accounting: "enabled",
    }
  ) {
    this._states = states
  }
  setState(module: string, state: string) {
    this._states[module] = state
  }
  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>> {
    return this._states as Partial<Record<ProductModuleKey, ModuleState>>
  }
}

/**
 * Fake scope resolver (D-EMP-8). Defaults to "all" with no linked
 * employee row; tests set a scope + employeeId to exercise
 * "own" / "direct-reports".
 */
export class FakeScopeResolver implements ScopeResolver {
  private _scope: ExpensesScope = "all"
  private _employeeId: string | null = null
  setScope(scope: ExpensesScope, employeeId: string | null = null) {
    this._scope = scope
    this._employeeId = employeeId
  }
  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{ scope: ExpensesScope; employeeId: string | null }> {
    return { scope: this._scope, employeeId: this._employeeId }
  }
}
