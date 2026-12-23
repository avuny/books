import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrAdvances,
  hrEmployees,
  hrExpenseCategories,
  hrExpenseClaimLines,
  hrExpenseClaims,
  hrLoanInstallments,
  hrLoans,
  organizations,
  type DB,
  type HrAdvance,
  type HrEmployee,
  type HrExpenseCategory,
  type HrExpenseClaim,
  type HrExpenseClaimLine,
  type HrLoan,
  type HrLoanInstallment,
  type NewHrAdvance,
  type NewHrExpenseCategory,
  type NewHrExpenseClaim,
  type NewHrExpenseClaimLine,
  type NewHrLoan,
  type NewHrLoanInstallment,
  type Tx,
} from "@avuny/db"
import type {
  ExpenseAdvanceStatus,
  ExpenseCategoryStatus,
  ExpenseClaimStatus,
  ExpenseLoanInstallmentStatus,
  ExpenseLoanStatus,
} from "@avuny/contracts/expenses"

// ── filter types ───────────────────────────────────────────────────────────

export type ExpenseCategoryListFilters = {
  status?: ExpenseCategoryStatus
  search?: string
  page: number
  pageSize: number
}

export type ExpenseClaimListFilters = {
  employeeId?: string
  /** Scope narrowing: only these employee ids (absent means "all"). */
  employeeIds?: string[]
  categoryId?: string
  status?: ExpenseClaimStatus
  expenseDateFrom?: string
  expenseDateTo?: string
  page: number
  pageSize: number
}

export type ExpenseAdvanceListFilters = {
  employeeId?: string
  /** Scope narrowing: only these employee ids (absent means "all"). */
  employeeIds?: string[]
  status?: ExpenseAdvanceStatus
  page: number
  pageSize: number
}

export type ExpenseLoanListFilters = {
  employeeId?: string
  /** Scope narrowing: only these employee ids (absent means "all"). */
  employeeIds?: string[]
  status?: ExpenseLoanStatus
  page: number
  pageSize: number
}

export type ExpenseLoanInstallmentListFilters = {
  status?: ExpenseLoanInstallmentStatus
  page: number
  pageSize: number
}

/** Fields the service may write through `update`. */
export type ExpenseCategoryPatch = Partial<
  Pick<
    NewHrExpenseCategory,
    | "code"
    | "nameEn"
    | "nameAr"
    | "descriptionEn"
    | "descriptionAr"
    | "expenseMappingKey"
    | "requiresReceipt"
    | "approvalThresholdMinor"
    | "status"
  >
>

export type ExpenseClaimPatch = Partial<
  Pick<
    NewHrExpenseClaim,
    | "currency"
    | "totalAmountMinor"
    | "status"
    | "note"
    | "decidedBy"
    | "decisionNote"
    | "decidedAt"
    | "reimbursedAt"
    | "reimbursementMethod"
  >
>

export type ExpenseAdvancePatch = Partial<
  Pick<
    NewHrAdvance,
    | "amountMinor"
    | "settledAmountMinor"
    | "currency"
    | "purpose"
    | "status"
    | "decidedBy"
    | "decisionNote"
    | "decidedAt"
    | "givenAt"
    | "settledAt"
  >
>

export type ExpenseLoanPatch = Partial<
  Pick<
    NewHrLoan,
    | "principalMinor"
    | "installmentCount"
    | "currency"
    | "purpose"
    | "firstDueDate"
    | "status"
    | "decidedBy"
    | "decisionNote"
    | "decidedAt"
    | "disbursedAt"
  >
>

export type ExpenseLoanInstallmentPatch = Partial<
  Pick<NewHrLoanInstallment, "status" | "paidAt" | "payrollRunId">
>

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveCategory = (orgId: string) =>
  and(eq(hrExpenseCategories.orgId, orgId), isNull(hrExpenseCategories.deletedAt))
const aliveClaim = (orgId: string) =>
  and(eq(hrExpenseClaims.orgId, orgId), isNull(hrExpenseClaims.deletedAt))
const aliveClaimLine = (orgId: string) =>
  and(
    eq(hrExpenseClaimLines.orgId, orgId),
    isNull(hrExpenseClaimLines.deletedAt)
  )
const aliveAdvance = (orgId: string) =>
  and(eq(hrAdvances.orgId, orgId), isNull(hrAdvances.deletedAt))
const aliveLoan = (orgId: string) =>
  and(eq(hrLoans.orgId, orgId), isNull(hrLoans.deletedAt))
/** Installments have no `deleted_at` (append-only, H8). */
const aliveInstallment = (orgId: string) =>
  eq(hrLoanInstallments.orgId, orgId)
const aliveEmployee = (orgId: string) =>
  and(eq(hrEmployees.orgId, orgId), isNull(hrEmployees.deletedAt))

async function countRows(
  exec: DB | Tx,
  table:
    | typeof hrExpenseCategories
    | typeof hrExpenseClaims
    | typeof hrExpenseClaimLines
    | typeof hrAdvances
    | typeof hrLoans
    | typeof hrLoanInstallments,
  where: SQL | undefined
): Promise<number> {
  const [counted] = await exec
    .select({ total: sql<number>`count(*)::int` })
    .from(table)
    .where(where)
  return counted?.total ?? 0
}

/** A bigint sum, as a digit string ("0" when there are no rows). */
async function sumMinor(
  query: Promise<Array<{ total: string | number | null }>>
): Promise<string> {
  const [row] = await query
  return String(row?.total ?? "0")
}

// ── factory ────────────────────────────────────────────────────────────────

export function createExpensesRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /* ------------------------------------------------------------ org */

    /** The org currency and time zone: balances use the currency, postings the time zone (H3). */
    async getOrgSettings(
      orgId: string,
      tx?: Tx
    ): Promise<{ defaultCurrency: string; timezone: string } | null> {
      const [row] = await exec(tx)
        .select({
          defaultCurrency: organizations.defaultCurrency,
          timezone: organizations.timezone,
        })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1)
      return row ?? null
    },

    /* ------------------------------------------------------------ employee (read-only) */

    /**
     * One employee row, for existence checks and the scope manager
     * chain. The expenses service never writes employee rows: it
     * only reads them (org-structure precedent).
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

    /** Direct reports of one employee (manager_id = the employee). */
    async findDirectReportIds(
      orgId: string,
      managerEmployeeId: string,
      tx?: Tx
    ): Promise<string[]> {
      const rows = await exec(tx)
        .select({ id: hrEmployees.id })
        .from(hrEmployees)
        .where(
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.managerId, managerEmployeeId)
          )
        )
      return rows.map((r) => r.id)
    },

    /* ------------------------------------------------------------ expense category */

    async insertExpenseCategory(
      orgId: string,
      values: Omit<NewHrExpenseCategory, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrExpenseCategory> {
      const [row] = await exec(tx)
        .insert(hrExpenseCategories)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Expense category insert returned no row")
      return row
    },

    async findExpenseCategoryById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrExpenseCategory | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrExpenseCategories)
        .where(and(aliveCategory(orgId), eq(hrExpenseCategories.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findExpenseCategoryByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrExpenseCategory | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrExpenseCategories)
        .where(and(aliveCategory(orgId), eq(hrExpenseCategories.code, code)))
        .limit(1)
      return row ?? null
    },

    async listExpenseCategories(
      orgId: string,
      filters: ExpenseCategoryListFilters,
      tx?: Tx
    ): Promise<{ rows: HrExpenseCategory[]; total: number }> {
      const search = filters.search
        ? (() => {
            const pattern = `%${escapeLike(filters.search as string)}%`
            return or(
              ilike(hrExpenseCategories.code, pattern),
              ilike(hrExpenseCategories.nameEn, pattern),
              ilike(hrExpenseCategories.nameAr, pattern)
            )
          })()
        : undefined
      const where = and(
        aliveCategory(orgId),
        filters.status
          ? eq(hrExpenseCategories.status, filters.status)
          : undefined,
        search
      )
      const rows = await exec(tx)
        .select()
        .from(hrExpenseCategories)
        .where(where)
        .orderBy(desc(hrExpenseCategories.createdAt), desc(hrExpenseCategories.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrExpenseCategories)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    /**
     * Picker rows: keyset-paginated (nameEn, id), ACTIVE by default
     * (the service resolves the default) — a picker lists usable
     * categories, not drafts. The name is `nameEn` (item-category
     * precedent; the web shows the org's working language name).
     */
    async listExpenseCategoryOptions(
      orgId: string,
      f: {
        search?: string
        after: { name: string; id: string } | null
        status: ExpenseCategoryStatus
        limit: number
      },
      tx?: Tx
    ): Promise<Array<{ id: string; name: string }>> {
      const conditions: SQL[] = [
        eq(hrExpenseCategories.orgId, orgId),
        isNull(hrExpenseCategories.deletedAt),
        eq(hrExpenseCategories.status, f.status),
      ]
      if (f.search) {
        const pattern = `%${escapeLike(f.search)}%`
        const search = or(
          ilike(hrExpenseCategories.nameEn, pattern),
          ilike(hrExpenseCategories.nameAr, pattern)
        )
        if (search) conditions.push(search)
      }
      if (f.after) {
        conditions.push(
          sql`(${hrExpenseCategories.nameEn}, ${hrExpenseCategories.id}) > (${f.after.name}::text, ${f.after.id}::uuid)`
        )
      }
      return exec(tx)
        .select({
          id: hrExpenseCategories.id,
          name: hrExpenseCategories.nameEn,
        })
        .from(hrExpenseCategories)
        .where(and(...conditions))
        .orderBy(asc(hrExpenseCategories.nameEn), asc(hrExpenseCategories.id))
        .limit(f.limit)
    },

    /**
     * Settlement-source picker rows for loans (#2049). A loan carries no name
     * or code, so the label is composed here: employee, principal with its
     * currency, first due date. Keyset pages newest-first on (created_at, id),
     * matching the loans list order; search matches the employee's names or the
     * loan's purpose.
     */
    async listExpenseLoanOptions(
      orgId: string,
      f: {
        search?: string
        after: { createdAt: string; id: string } | null
        status?: ExpenseLoanStatus
        limit: number
      },
      tx?: Tx
    ): Promise<Array<{ id: string; name: string; createdAt: Date }>> {
      const conditions: SQL[] = [
        eq(hrLoans.orgId, orgId),
        isNull(hrLoans.deletedAt),
        isNull(hrEmployees.deletedAt),
      ]
      if (f.status) conditions.push(eq(hrLoans.status, f.status))
      if (f.search) {
        const pattern = `%${escapeLike(f.search)}%`
        const search = or(
          ilike(hrEmployees.firstNameEn, pattern),
          ilike(hrEmployees.lastNameEn, pattern),
          ilike(hrEmployees.firstNameAr, pattern),
          ilike(hrEmployees.lastNameAr, pattern),
          ilike(hrLoans.purpose, pattern)
        )
        if (search) conditions.push(search)
      }
      if (f.after) {
        conditions.push(
          sql`(${hrLoans.createdAt}, ${hrLoans.id}) < (${f.after.createdAt}::timestamptz, ${f.after.id}::uuid)`
        )
      }
      return exec(tx)
        .select({
          id: hrLoans.id,
          createdAt: hrLoans.createdAt,
          name: sql<string>`${hrEmployees.lastNameEn} || ' ' || ${hrEmployees.firstNameEn} || ' — ' || trim_scale(${hrLoans.principalMinor} / 100.0)::text || ' ' || ${hrLoans.currency} || ' — ' || to_char(${hrLoans.firstDueDate}, 'YYYY-MM-DD')`,
        })
        .from(hrLoans)
        .innerJoin(hrEmployees, eq(hrEmployees.id, hrLoans.employeeId))
        .where(and(...conditions))
        .orderBy(desc(hrLoans.createdAt), desc(hrLoans.id))
        .limit(f.limit)
    },

    /**
     * Settlement-source picker rows for advances (#2049), the loan query's
     * twin: composed label, newest-first keyset on (created_at, id), search on
     * the employee's names or the advance's purpose.
     */
    async listExpenseAdvanceOptions(
      orgId: string,
      f: {
        search?: string
        after: { createdAt: string; id: string } | null
        status?: ExpenseAdvanceStatus
        limit: number
      },
      tx?: Tx
    ): Promise<Array<{ id: string; name: string; createdAt: Date }>> {
      const conditions: SQL[] = [
        eq(hrAdvances.orgId, orgId),
        isNull(hrAdvances.deletedAt),
        isNull(hrEmployees.deletedAt),
      ]
      if (f.status) conditions.push(eq(hrAdvances.status, f.status))
      if (f.search) {
        const pattern = `%${escapeLike(f.search)}%`
        const search = or(
          ilike(hrEmployees.firstNameEn, pattern),
          ilike(hrEmployees.lastNameEn, pattern),
          ilike(hrEmployees.firstNameAr, pattern),
          ilike(hrEmployees.lastNameAr, pattern),
          ilike(hrAdvances.purpose, pattern)
        )
        if (search) conditions.push(search)
      }
      if (f.after) {
        conditions.push(
          sql`(${hrAdvances.createdAt}, ${hrAdvances.id}) < (${f.after.createdAt}::timestamptz, ${f.after.id}::uuid)`
        )
      }
      return exec(tx)
        .select({
          id: hrAdvances.id,
          createdAt: hrAdvances.createdAt,
          name: sql<string>`${hrEmployees.lastNameEn} || ' ' || ${hrEmployees.firstNameEn} || ' — ' || trim_scale(${hrAdvances.amountMinor} / 100.0)::text || ' ' || ${hrAdvances.currency} || ' — ' || to_char(${hrAdvances.createdAt}, 'YYYY-MM-DD')`,
        })
        .from(hrAdvances)
        .innerJoin(hrEmployees, eq(hrEmployees.id, hrAdvances.employeeId))
        .where(and(...conditions))
        .orderBy(desc(hrAdvances.createdAt), desc(hrAdvances.id))
        .limit(f.limit)
    },

    async updateExpenseCategory(
      orgId: string,
      id: string,
      patch: ExpenseCategoryPatch,
      tx?: Tx
    ): Promise<HrExpenseCategory | null> {
      const [row] = await exec(tx)
        .update(hrExpenseCategories)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveCategory(orgId), eq(hrExpenseCategories.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteExpenseCategory(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrExpenseCategory | null> {
      const [row] = await exec(tx)
        .update(hrExpenseCategories)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveCategory(orgId), eq(hrExpenseCategories.id, id)))
        .returning()
      return row ?? null
    },

    /** Claim lines still using a category — the delete guard reads this. */
    async countClaimLinesForCategory(
      orgId: string,
      categoryId: string,
      tx?: Tx
    ): Promise<number> {
      return countRows(
        exec(tx),
        hrExpenseClaimLines,
        and(
          aliveClaimLine(orgId),
          eq(hrExpenseClaimLines.expenseCategoryId, categoryId)
        )
      )
    },

    /* ------------------------------------------------------------ expense claim */

    async insertExpenseClaim(
      orgId: string,
      values: Omit<NewHrExpenseClaim, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrExpenseClaim> {
      const [row] = await exec(tx)
        .insert(hrExpenseClaims)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Expense claim insert returned no row")
      return row
    },

    /** Bulk insert of a claim's lines; returns the inserted rows. */
    async insertExpenseClaimLines(
      orgId: string,
      claimId: string,
      lines: Array<Omit<NewHrExpenseClaimLine, "id" | "orgId" | "claimId">>,
      tx?: Tx
    ): Promise<HrExpenseClaimLine[]> {
      if (lines.length === 0) return []
      return exec(tx)
        .insert(hrExpenseClaimLines)
        .values(lines.map((line) => ({ ...line, orgId, claimId })))
        .returning()
    },

    async findExpenseClaimById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrExpenseClaim | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrExpenseClaims)
        .where(and(aliveClaim(orgId), eq(hrExpenseClaims.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async listExpenseClaims(
      orgId: string,
      filters: ExpenseClaimListFilters,
      tx?: Tx
    ): Promise<{ rows: HrExpenseClaim[]; total: number }> {
      // Category and expense-date filters live on the lines, so they
      // are EXISTS subqueries against the claim (a claim matches when
      // any of its alive lines matches).
      const where = and(
        aliveClaim(orgId),
        filters.employeeId
          ? eq(hrExpenseClaims.employeeId, filters.employeeId)
          : undefined,
        filters.employeeIds
          ? inArray(hrExpenseClaims.employeeId, filters.employeeIds)
          : undefined,
        filters.categoryId
          ? sql`exists (select 1 from ${hrExpenseClaimLines} where ${hrExpenseClaimLines.claimId} = ${hrExpenseClaims.id} and ${hrExpenseClaimLines.expenseCategoryId} = ${filters.categoryId} and ${hrExpenseClaimLines.deletedAt} is null)`
          : undefined,
        filters.status
          ? eq(hrExpenseClaims.status, filters.status)
          : undefined,
        filters.expenseDateFrom
          ? sql`exists (select 1 from ${hrExpenseClaimLines} where ${hrExpenseClaimLines.claimId} = ${hrExpenseClaims.id} and ${hrExpenseClaimLines.expenseDate} >= ${filters.expenseDateFrom} and ${hrExpenseClaimLines.deletedAt} is null)`
          : undefined,
        filters.expenseDateTo
          ? sql`exists (select 1 from ${hrExpenseClaimLines} where ${hrExpenseClaimLines.claimId} = ${hrExpenseClaims.id} and ${hrExpenseClaimLines.expenseDate} <= ${filters.expenseDateTo} and ${hrExpenseClaimLines.deletedAt} is null)`
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrExpenseClaims)
        .where(where)
        .orderBy(desc(hrExpenseClaims.createdAt), desc(hrExpenseClaims.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrExpenseClaims)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateExpenseClaim(
      orgId: string,
      id: string,
      patch: ExpenseClaimPatch,
      tx?: Tx
    ): Promise<HrExpenseClaim | null> {
      const [row] = await exec(tx)
        .update(hrExpenseClaims)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveClaim(orgId), eq(hrExpenseClaims.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteExpenseClaim(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrExpenseClaim | null> {
      const [row] = await exec(tx)
        .update(hrExpenseClaims)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveClaim(orgId), eq(hrExpenseClaims.id, id)))
        .returning()
      return row ?? null
    },

    /** A DRAFT edit replaces the lines wholesale: soft-delete the old set first. */
    async softDeleteExpenseClaimLinesForClaim(
      orgId: string,
      claimId: string,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(hrExpenseClaimLines)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            aliveClaimLine(orgId),
            eq(hrExpenseClaimLines.claimId, claimId)
          )
        )
    },

    /** One claim's alive lines, in creation order (the DTO embeds them). */
    async listExpenseClaimLines(
      orgId: string,
      claimId: string,
      tx?: Tx
    ): Promise<HrExpenseClaimLine[]> {
      return exec(tx)
        .select()
        .from(hrExpenseClaimLines)
        .where(
          and(aliveClaimLine(orgId), eq(hrExpenseClaimLines.claimId, claimId))
        )
        .orderBy(asc(hrExpenseClaimLines.createdAt), asc(hrExpenseClaimLines.id))
    },

    /** Alive lines for a page of claims, in one query (the list mapper). */
    async listExpenseClaimLinesByClaimIds(
      orgId: string,
      claimIds: string[],
      tx?: Tx
    ): Promise<HrExpenseClaimLine[]> {
      if (claimIds.length === 0) return []
      return exec(tx)
        .select()
        .from(hrExpenseClaimLines)
        .where(
          and(
            aliveClaimLine(orgId),
            inArray(hrExpenseClaimLines.claimId, claimIds)
          )
        )
        .orderBy(asc(hrExpenseClaimLines.createdAt), asc(hrExpenseClaimLines.id))
    },

    /** DRAFT claims — a canDisable blocker. */
    async countDraftClaims(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrExpenseClaims,
        and(aliveClaim(orgId), eq(hrExpenseClaims.status, "DRAFT"))
      )
    },

    /** SUBMITTED claims — a canDisable blocker. */
    async countSubmittedClaims(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrExpenseClaims,
        and(aliveClaim(orgId), eq(hrExpenseClaims.status, "SUBMITTED"))
      )
    },

    /**
     * R1 — the open-claims balance for one employee: the sum of the
     * stored totals of DRAFT + SUBMITTED + APPROVED claims (a
     * REIMBURSED claim is closed; a REJECTED one never pays out).
     */
    async sumOpenClaimsForEmployee(
      orgId: string,
      employeeId: string,
      tx?: Tx
    ): Promise<string> {
      return sumMinor(
        exec(tx)
          .select({
            total: sql<string>`coalesce(sum(${hrExpenseClaims.totalAmountMinor}), 0)`,
          })
          .from(hrExpenseClaims)
          .where(
            and(
              aliveClaim(orgId),
              eq(hrExpenseClaims.employeeId, employeeId),
              inArray(hrExpenseClaims.status, ["DRAFT", "SUBMITTED", "APPROVED"])
            )
          )
      )
    },

    /** R1 — the approved-but-unreimbursed part of the open claims. */
    async sumApprovedUnreimbursedForEmployee(
      orgId: string,
      employeeId: string,
      tx?: Tx
    ): Promise<string> {
      return sumMinor(
        exec(tx)
          .select({
            total: sql<string>`coalesce(sum(${hrExpenseClaims.totalAmountMinor}), 0)`,
          })
          .from(hrExpenseClaims)
          .where(
            and(
              aliveClaim(orgId),
              eq(hrExpenseClaims.employeeId, employeeId),
              eq(hrExpenseClaims.status, "APPROVED")
            )
          )
      )
    },

    /* ------------------------------------------------------------ advance */

    async insertExpenseAdvance(
      orgId: string,
      values: Omit<NewHrAdvance, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrAdvance> {
      const [row] = await exec(tx)
        .insert(hrAdvances)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Expense advance insert returned no row")
      return row
    },

    async findExpenseAdvanceById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrAdvance | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrAdvances)
        .where(and(aliveAdvance(orgId), eq(hrAdvances.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async listExpenseAdvances(
      orgId: string,
      filters: ExpenseAdvanceListFilters,
      tx?: Tx
    ): Promise<{ rows: HrAdvance[]; total: number }> {
      const where = and(
        aliveAdvance(orgId),
        filters.employeeId
          ? eq(hrAdvances.employeeId, filters.employeeId)
          : undefined,
        filters.employeeIds
          ? inArray(hrAdvances.employeeId, filters.employeeIds)
          : undefined,
        filters.status ? eq(hrAdvances.status, filters.status) : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrAdvances)
        .where(where)
        .orderBy(desc(hrAdvances.createdAt), desc(hrAdvances.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrAdvances)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateExpenseAdvance(
      orgId: string,
      id: string,
      patch: ExpenseAdvancePatch,
      tx?: Tx
    ): Promise<HrAdvance | null> {
      const [row] = await exec(tx)
        .update(hrAdvances)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveAdvance(orgId), eq(hrAdvances.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteExpenseAdvance(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrAdvance | null> {
      const [row] = await exec(tx)
        .update(hrAdvances)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveAdvance(orgId), eq(hrAdvances.id, id)))
        .returning()
      return row ?? null
    },

    /** DRAFT advances — a canDisable blocker. */
    async countDraftAdvances(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrAdvances,
        and(aliveAdvance(orgId), eq(hrAdvances.status, "DRAFT"))
      )
    },

    /** SUBMITTED advances — a canDisable blocker. */
    async countSubmittedAdvances(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrAdvances,
        and(aliveAdvance(orgId), eq(hrAdvances.status, "SUBMITTED"))
      )
    },

    /**
     * R1 — the open-advances balance for one employee: the sum of the
     * remaining balances (amount minus settled) of GIVEN advances.
     * An advance that is SETTLED or RECOVERED owes nothing.
     */
    async sumOpenAdvancesForEmployee(
      orgId: string,
      employeeId: string,
      tx?: Tx
    ): Promise<string> {
      return sumMinor(
        exec(tx)
          .select({
            total: sql<string>`coalesce(sum(${hrAdvances.amountMinor} - ${hrAdvances.settledAmountMinor}), 0)`,
          })
          .from(hrAdvances)
          .where(
            and(
              aliveAdvance(orgId),
              eq(hrAdvances.employeeId, employeeId),
              eq(hrAdvances.status, "GIVEN")
            )
          )
      )
    },

    /* ------------------------------------------------------------ loan */

    async insertExpenseLoan(
      orgId: string,
      values: Omit<NewHrLoan, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrLoan> {
      const [row] = await exec(tx)
        .insert(hrLoans)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Expense loan insert returned no row")
      return row
    },

    async findExpenseLoanById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrLoan | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrLoans)
        .where(and(aliveLoan(orgId), eq(hrLoans.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async listExpenseLoans(
      orgId: string,
      filters: ExpenseLoanListFilters,
      tx?: Tx
    ): Promise<{ rows: HrLoan[]; total: number }> {
      const where = and(
        aliveLoan(orgId),
        filters.employeeId
          ? eq(hrLoans.employeeId, filters.employeeId)
          : undefined,
        filters.employeeIds
          ? inArray(hrLoans.employeeId, filters.employeeIds)
          : undefined,
        filters.status ? eq(hrLoans.status, filters.status) : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrLoans)
        .where(where)
        .orderBy(desc(hrLoans.createdAt), desc(hrLoans.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrLoans)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateExpenseLoan(
      orgId: string,
      id: string,
      patch: ExpenseLoanPatch,
      tx?: Tx
    ): Promise<HrLoan | null> {
      const [row] = await exec(tx)
        .update(hrLoans)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveLoan(orgId), eq(hrLoans.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteExpenseLoan(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrLoan | null> {
      const [row] = await exec(tx)
        .update(hrLoans)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveLoan(orgId), eq(hrLoans.id, id)))
        .returning()
      return row ?? null
    },

    /** DRAFT loans — a canDisable blocker. */
    async countDraftLoans(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrLoans,
        and(aliveLoan(orgId), eq(hrLoans.status, "DRAFT"))
      )
    },

    /** SUBMITTED loans — a canDisable blocker. */
    async countSubmittedLoans(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrLoans,
        and(aliveLoan(orgId), eq(hrLoans.status, "SUBMITTED"))
      )
    },

    /**
     * R1 — the open-loans balance for one employee: the principal of
     * DISBURSED loans minus the PAID installments on them. A loan
     * that is REPAID owes nothing; an APPROVED loan has not paid out.
     */
    async sumOpenLoanOutstandingForEmployee(
      orgId: string,
      employeeId: string,
      tx?: Tx
    ): Promise<string> {
      const principal = await sumMinor(
        exec(tx)
          .select({
            total: sql<string>`coalesce(sum(${hrLoans.principalMinor}), 0)`,
          })
          .from(hrLoans)
          .where(
            and(
              aliveLoan(orgId),
              eq(hrLoans.employeeId, employeeId),
              eq(hrLoans.status, "DISBURSED")
            )
          )
      )
      const paid = await sumMinor(
        exec(tx)
          .select({
            total: sql<string>`coalesce(sum(${hrLoanInstallments.amountMinor}), 0)`,
          })
          .from(hrLoanInstallments)
          .innerJoin(hrLoans, eq(hrLoanInstallments.loanId, hrLoans.id))
          .where(
            and(
              aliveLoan(orgId),
              eq(hrLoans.employeeId, employeeId),
              eq(hrLoans.status, "DISBURSED"),
              eq(hrLoanInstallments.status, "PAID")
            )
          )
      )
      return (BigInt(principal) - BigInt(paid)).toString()
    },

    /* ------------------------------------------------------------ loan installments */

    /** Bulk insert of a loan's schedule at approval; returns the inserted rows. */
    async insertLoanInstallments(
      orgId: string,
      loanId: string,
      rows: Array<Omit<NewHrLoanInstallment, "id" | "orgId" | "loanId">>,
      tx?: Tx
    ): Promise<HrLoanInstallment[]> {
      if (rows.length === 0) return []
      return exec(tx)
        .insert(hrLoanInstallments)
        .values(rows.map((row) => ({ ...row, orgId, loanId })))
        .returning()
    },

    async findLoanInstallmentById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrLoanInstallment | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrLoanInstallments)
        .where(and(aliveInstallment(orgId), eq(hrLoanInstallments.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    /** One loan's schedule, in sequence order (the DTO embeds it). */
    async listLoanInstallments(
      orgId: string,
      loanId: string,
      filters: ExpenseLoanInstallmentListFilters,
      tx?: Tx
    ): Promise<{ rows: HrLoanInstallment[]; total: number }> {
      const where = and(
        aliveInstallment(orgId),
        eq(hrLoanInstallments.loanId, loanId),
        filters.status
          ? eq(hrLoanInstallments.status, filters.status)
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrLoanInstallments)
        .where(where)
        .orderBy(asc(hrLoanInstallments.sequence))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrLoanInstallments)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateLoanInstallment(
      orgId: string,
      id: string,
      patch: ExpenseLoanInstallmentPatch,
      tx?: Tx
    ): Promise<HrLoanInstallment | null> {
      const [row] = await exec(tx)
        .update(hrLoanInstallments)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveInstallment(orgId), eq(hrLoanInstallments.id, id)))
        .returning()
      return row ?? null
    },

    /** Every installment of a loan, in sequence order (the REPAID check). */
    async listAllLoanInstallments(
      orgId: string,
      loanId: string,
      tx?: Tx
    ): Promise<HrLoanInstallment[]> {
      return exec(tx)
        .select()
        .from(hrLoanInstallments)
        .where(
          and(aliveInstallment(orgId), eq(hrLoanInstallments.loanId, loanId))
        )
        .orderBy(asc(hrLoanInstallments.sequence))
    },

    /** Installments for a page of loans, in one query (the list mapper). */
    async listLoanInstallmentsByLoanIds(
      orgId: string,
      loanIds: string[],
      tx?: Tx
    ): Promise<HrLoanInstallment[]> {
      if (loanIds.length === 0) return []
      return exec(tx)
        .select()
        .from(hrLoanInstallments)
        .where(
          and(
            aliveInstallment(orgId),
            inArray(hrLoanInstallments.loanId, loanIds)
          )
        )
        .orderBy(asc(hrLoanInstallments.sequence))
    },
  }
}

export type ExpensesRepository = ReturnType<typeof createExpensesRepository>
