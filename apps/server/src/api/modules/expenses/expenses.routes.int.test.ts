import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import type {
  CancelExpenseClaimResponse,
  DecideExpenseAdvanceResponse,
  DecideExpenseClaimResponse,
  DecideExpenseLoanResponse,
  DisburseExpenseLoanResponse,
  GiveExpenseAdvanceResponse,
  RecoverExpenseAdvanceResponse,
  ReimburseExpenseClaimResponse,
  SettleExpenseAdvanceResponse,
  DeleteExpenseCategoryResponse,
  ExpenseAdvanceDto,
  ExpenseCategoryDto,
  ExpenseCategoryOffsetListResponse,
  ExpenseClaimDto,
  ExpenseClaimOffsetListResponse,
  ExpenseEmployeeBalanceDto,
  ExpenseLoanDto,
  ExpenseLoanInstallmentOffsetListResponse,
} from "@avuny/contracts/expenses"
import { ExpenseErrorCode } from "@avuny/contracts/expenses"
import type { EmployeeDto } from "@avuny/contracts/employee"
import {
  hrAdvances,
  hrEmployees,
  hrExpenseClaimLines,
  hrExpenseClaims,
  hrLoans,
  journalEntries,
  organizationActivityLogs,
} from "@avuny/db"
import { db } from "../../db.js"
import { expenseJournalSourceId } from "./expenses.service.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  disableHrExpenses,
  enableAccountingForPosting,
  enableHrCore,
  enableHrExpenses,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

describe("expenses routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /** Fresh tenant with `hr_core`, `hr_expenses` and `accounting` enabled (chart seeded). */
  async function createHrTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableHrCore(org.id)
    await enableHrExpenses(org.id)
    await enableAccountingForPosting(org.id)
    return { owner, org }
  }

  function base(orgId: string): string {
    return `/expenses/organizations/${orgId}/hr`
  }

  function employeeBase(orgId: string): string {
    return `/employee/organizations/${orgId}/hr/employees`
  }

  async function createEmployee(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<EmployeeDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<EmployeeDto>(employeeBase(org.id), {
        json: {
          firstNameEn: `Emp ${id}`,
          lastNameEn: "Test",
          firstNameAr: "موظف",
          lastNameAr: "اختبار",
          nationalId: `TEST-${id}`,
          birthDate: "1990-05-01",
          hireDate: "2026-01-05",
          ...overrides,
        },
      }),
      201
    )
  }

  async function createCategory(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<ExpenseCategoryDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<ExpenseCategoryDto>(
        `${base(org.id)}/expense-categories`,
        {
          json: {
            code: `CAT-${id}`.slice(0, 32),
            nameEn: `Category ${id}`,
            nameAr: "تصنيف",
            expenseMappingKey: "GENERAL_EXPENSES",
            requiresReceipt: false,
            ...overrides,
          },
        }
      ),
      201
    )
  }

  /** Categories are created DRAFT (D-HR-15); activate one so claims can use it. */
  async function activateCategory(
    owner: TestUser,
    org: TestOrganization,
    categoryId: string
  ): Promise<ExpenseCategoryDto> {
    return expectOk(
      await owner.api.patch<ExpenseCategoryDto>(
        `${base(org.id)}/expense-categories/${categoryId}`,
        { json: { status: "ACTIVE" } }
      )
    )
  }

  async function createClaim(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    categoryId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<ExpenseClaimDto> {
    return expectOk(
      await owner.api.post<ExpenseClaimDto>(`${base(org.id)}/expenses`, {
        json: {
          employeeId,
          currency: "USD",
          lines: [
            {
              categoryId,
              expenseDate: "2026-01-05",
              description: "Taxi to the airport",
              amountMinor: "10000",
            },
            {
              categoryId,
              expenseDate: "2026-01-06",
              description: "Client dinner",
              amountMinor: "5000",
            },
          ],
          ...overrides,
        },
      }),
      201
    )
  }

  async function createAdvance(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<ExpenseAdvanceDto> {
    return expectOk(
      await owner.api.post<ExpenseAdvanceDto>(`${base(org.id)}/advances`, {
        json: {
          employeeId,
          amountMinor: "50000",
          currency: "USD",
          purpose: "Conference travel float",
          ...overrides,
        },
      }),
      201
    )
  }

  async function createLoan(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<ExpenseLoanDto> {
    return expectOk(
      await owner.api.post<ExpenseLoanDto>(`${base(org.id)}/loans`, {
        json: {
          employeeId,
          principalMinor: "120000",
          installmentCount: 3,
          currency: "USD",
          purpose: "Emergency loan",
          firstDueDate: "2026-02-01",
          ...overrides,
        },
      }),
      201
    )
  }

  /**
   * Seed a SUBMITTED claim directly: the owner is the only HTTP caller,
   * so a claim created through the API is always requestedBy the owner
   * — and the owner can never approve their own claim (H12). Seeding
   * requestedBy as another user lets the approval happy path run
   * through HTTP.
   */
  async function seedSubmittedClaim(input: {
    org: TestOrganization
    employeeId: string
    lines: Array<{
      categoryId: string
      expenseDate: string
      description: string
      amountMinor: string
    }>
    requestedBy?: string
  }): Promise<string> {
    const total = input.lines.reduce(
      (sum, line) => sum + BigInt(line.amountMinor),
      0n
    )
    const [row] = await db
      .insert(hrExpenseClaims)
      .values({
        orgId: input.org.id,
        employeeId: input.employeeId,
        currency: "USD",
        totalAmountMinor: Number(total),
        status: "SUBMITTED",
        requestedBy: input.requestedBy ?? randomUUID(),
        note: "Seeded submitted claim",
      })
      .returning({ id: hrExpenseClaims.id })
    if (!row) throw new Error("Seeded claim insert returned no row")
    await db.insert(hrExpenseClaimLines).values(
      input.lines.map((line) => ({
        orgId: input.org.id,
        claimId: row.id,
        expenseCategoryId: line.categoryId,
        expenseDate: line.expenseDate,
        description: line.description,
        amountMinor: Number(line.amountMinor),
      }))
    )
    return row.id
  }

  async function seedSubmittedAdvance(input: {
    org: TestOrganization
    employeeId: string
    amountMinor?: string
    requestedBy?: string
  }): Promise<string> {
    const [row] = await db
      .insert(hrAdvances)
      .values({
        orgId: input.org.id,
        employeeId: input.employeeId,
        amountMinor: Number(input.amountMinor ?? "50000"),
        settledAmountMinor: 0,
        currency: "USD",
        purpose: "Seeded advance",
        status: "SUBMITTED",
        requestedBy: input.requestedBy ?? randomUUID(),
      })
      .returning({ id: hrAdvances.id })
    if (!row) throw new Error("Seeded advance insert returned no row")
    return row.id
  }

  async function seedSubmittedLoan(input: {
    org: TestOrganization
    employeeId: string
    principalMinor?: string
    installmentCount?: number
    requestedBy?: string
  }): Promise<string> {
    const [row] = await db
      .insert(hrLoans)
      .values({
        orgId: input.org.id,
        employeeId: input.employeeId,
        principalMinor: Number(input.principalMinor ?? "120000"),
        installmentCount: input.installmentCount ?? 3,
        currency: "USD",
        purpose: "Seeded loan",
        firstDueDate: "2026-02-01",
        status: "SUBMITTED",
        requestedBy: input.requestedBy ?? randomUUID(),
      })
      .returning({ id: hrLoans.id })
    if (!row) throw new Error("Seeded loan insert returned no row")
    return row.id
  }

  async function journalBySourceId(
    orgId: string,
    sourceId: string
  ): Promise<Array<{ id: string; sourceType: string | null }>> {
    return db
      .select({ id: journalEntries.id, sourceType: journalEntries.sourceType })
      .from(journalEntries)
      .where(eq(journalEntries.sourceId, sourceId))
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every expenses route without a token", async () => {
      const b = base(ZERO_ORG)
      const id = randomUUID()
      // Claims
      expectFailure(await t.anonymous.get(`${b}/expenses`), 401)
      expectFailure(await t.anonymous.post(`${b}/expenses`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/expenses/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${b}/expenses/${id}`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/expenses/${id}/submit`, {}), 401)
      expectFailure(await t.anonymous.post(`${b}/expenses/${id}/decide`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/expenses/${id}/cancel`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/expenses/${id}/reimburse`, { json: {} }), 401)
      // Advances
      expectFailure(await t.anonymous.get(`${b}/advances`), 401)
      expectFailure(await t.anonymous.post(`${b}/advances`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/advances/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${b}/advances/${id}`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/advances/${id}/submit`, {}), 401)
      expectFailure(await t.anonymous.post(`${b}/advances/${id}/decide`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/advances/${id}/cancel`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/advances/${id}/give`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/advances/${id}/settle`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/advances/${id}/recover`, { json: {} }), 401)
      // Loans
      expectFailure(await t.anonymous.get(`${b}/loans`), 401)
      expectFailure(await t.anonymous.post(`${b}/loans`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/loans/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${b}/loans/${id}`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/loans/${id}/submit`, {}), 401)
      expectFailure(await t.anonymous.post(`${b}/loans/${id}/decide`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/loans/${id}/cancel`, { json: {} }), 401)
      expectFailure(await t.anonymous.post(`${b}/loans/${id}/disburse`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/loans/${id}/installments`), 401)
      expectFailure(await t.anonymous.get(`${b}/loans/options`), 401)
      expectFailure(await t.anonymous.get(`${b}/advances/options`), 401)
      // Categories + balances
      expectFailure(await t.anonymous.get(`${b}/expense-categories`), 401)
      expectFailure(await t.anonymous.post(`${b}/expense-categories`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/expense-categories/options`), 401)
      expectFailure(await t.anonymous.get(`${b}/expense-categories/${id}`), 401)
      expectFailure(await t.anonymous.patch(`${b}/expense-categories/${id}`, { json: {} }), 401)
      expectFailure(await t.anonymous.delete(`${b}/expense-categories/${id}`), 401)
      expectFailure(await t.anonymous.get(`${b}/expense-balances?employeeId=${id}`), 401)
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createHrTenant()
      const outsider = await createUser(t.app)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      const claim = await createClaim(owner, org, employee.id, category.id)
      const advance = await createAdvance(owner, org, employee.id)
      const loan = await createLoan(owner, org, employee.id)
      const b = base(org.id)

      // Reads: 403 (the permission check runs before any data is touched).
      expectFailure(await outsider.api.get(`${b}/expenses`), 403)
      expectFailure(await outsider.api.get(`${b}/expenses/${claim.id}`), 403)
      expectFailure(await outsider.api.get(`${b}/advances`), 403)
      expectFailure(await outsider.api.get(`${b}/advances/${advance.id}`), 403)
      expectFailure(await outsider.api.get(`${b}/loans`), 403)
      expectFailure(await outsider.api.get(`${b}/loans/${loan.id}`), 403)
      expectFailure(await outsider.api.get(`${b}/loans/${loan.id}/installments`), 403)
      expectFailure(await outsider.api.get(`${b}/loans/options`), 403)
      expectFailure(await outsider.api.get(`${b}/advances/options`), 403)
      expectFailure(await outsider.api.get(`${b}/expense-categories`), 403)
      expectFailure(await outsider.api.get(`${b}/expense-categories/options`), 403)
      expectFailure(await outsider.api.get(`${b}/expense-categories/${category.id}`), 403)
      expectFailure(
        await outsider.api.get(`${b}/expense-balances?employeeId=${employee.id}`),
        403
      )

      // Writes: 403.
      expectFailure(
        await outsider.api.post(`${b}/expenses`, {
          json: {
            employeeId: employee.id,
            currency: "USD",
            lines: [
              {
                categoryId: category.id,
                expenseDate: "2026-01-05",
                description: "Nope",
                amountMinor: "1000",
              },
            ],
          },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/expenses/${claim.id}/submit`, {}),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/advances/${advance.id}/give`, {
          json: { method: "CASH" },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/loans/${loan.id}/disburse`, {
          json: { method: "BANK" },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/expense-categories`, {
          json: { code: "NOPE", nameEn: "Nope", nameAr: "لا" },
        }),
        403
      )
    })

    it("returns 404 when another organization guesses an id (tenant isolation)", async () => {
      const first = await createHrTenant()
      const second = await createHrTenant()
      const employee = await createEmployee(first.owner, first.org)
      const category = await createCategory(first.owner, first.org)
      await activateCategory(first.owner, first.org, category.id)
      const claim = await createClaim(
        first.owner,
        first.org,
        employee.id,
        category.id
      )
      const advance = await createAdvance(first.owner, first.org, employee.id)
      const loan = await createLoan(first.owner, first.org, employee.id)
      const b = base(second.org.id)

      expectFailure(
        await second.owner.api.get(`${b}/expenses/${claim.id}`),
        404,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND
      )
      expectFailure(
        await second.owner.api.get(`${b}/advances/${advance.id}`),
        404,
        ExpenseErrorCode.HR_ADVANCE_NOT_FOUND
      )
      expectFailure(
        await second.owner.api.get(`${b}/loans/${loan.id}`),
        404,
        ExpenseErrorCode.HR_LOAN_NOT_FOUND
      )
      expectFailure(
        await second.owner.api.get(`${b}/expense-categories/${category.id}`),
        404,
        ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND
      )
      const listed = expectOk(
        await second.owner.api.get<ExpenseClaimOffsetListResponse>(
          `${b}/expenses?page=1&pageSize=20`
        )
      )
      expect(listed.total).toBe(0)
    })

    it("refuses a claim line whose category belongs to another organization (tenant isolation, soft reference)", async () => {
      const first = await createHrTenant()
      const second = await createHrTenant()
      const employee = await createEmployee(first.owner, first.org)
      const foreignCategory = await createCategory(second.owner, second.org)
      await activateCategory(second.owner, second.org, foreignCategory.id)
      // No FK on hr_expense_claim_lines.expense_category_id: only the
      // service keeps tenants apart here (Bot-001 review, #754).
      expectFailure(
        await first.owner.api.post(`${base(first.org.id)}/expenses`, {
          json: {
            employeeId: employee.id,
            currency: "USD",
            lines: [
              {
                categoryId: foreignCategory.id,
                expenseDate: "2026-01-05",
                description: "Taxi to the airport",
                amountMinor: "10000",
              },
            ],
          },
        }),
        404,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND
      )
    })

    it("refuses a claim whose employee belongs to another organization (tenant isolation, soft reference)", async () => {
      const first = await createHrTenant()
      const second = await createHrTenant()
      const foreignEmployee = await createEmployee(second.owner, second.org)
      const category = await createCategory(first.owner, first.org)
      await activateCategory(first.owner, first.org, category.id)
      // No FK on hr_expense_claims.employee_id: only the service keeps
      // tenants apart here (Bot-001 review, #754).
      expectFailure(
        await first.owner.api.post(`${base(first.org.id)}/expenses`, {
          json: {
            employeeId: foreignEmployee.id,
            currency: "USD",
            lines: [
              {
                categoryId: category.id,
                expenseDate: "2026-01-05",
                description: "Taxi to the airport",
                amountMinor: "10000",
              },
            ],
          },
        }),
        404,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND
      )
    })

    it("never serves installments for a loan from another organization (tenant isolation, soft reference)", async () => {
      const first = await createHrTenant()
      const second = await createHrTenant()
      const employee = await createEmployee(second.owner, second.org)
      const seededId = await seedSubmittedLoan({
        org: second.org,
        employeeId: employee.id,
      })
      const decided = expectOk(
        await second.owner.api.post<DecideExpenseLoanResponse>(
          `${base(second.org.id)}/loans/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      expect(decided.loan.installments).toHaveLength(3)
      // No FK on hr_loan_installments.loan_id: only the service keeps
      // tenants apart here — the installments sub-resource resolves
      // its loan org-scoped (Bot-001 review, #754).
      expectFailure(
        await first.owner.api.get<ExpenseLoanInstallmentOffsetListResponse>(
          `${base(first.org.id)}/loans/${seededId}/installments?page=1&pageSize=20`
        ),
        404,
        ExpenseErrorCode.HR_LOAN_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_expenses is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes hr_expenses, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createHrTenant()
      await disableHrExpenses(org.id)
      const b = base(org.id)

      const denied = await owner.api.post(`${b}/expenses`, {
        json: {
          employeeId: randomUUID(),
          currency: "USD",
          lines: [
            {
              categoryId: randomUUID(),
              expenseDate: "2026-01-05",
              description: "Taxi",
              amountMinor: "1000",
            },
          ],
        },
      })
      expectFailure(
        denied,
        403,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
      )

      // Reads stay open while disabled (H11).
      const listed = expectOk(
        await owner.api.get<ExpenseClaimOffsetListResponse>(`${b}/expenses`)
      )
      expect(listed.items).toEqual([])
    })

    it("retains data while disabled and restores writes on re-enable (H11)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      const claim = await createClaim(owner, org, employee.id, category.id)
      const b = base(org.id)

      await disableHrExpenses(org.id)
      expectFailure(
        await owner.api.post(`${b}/expenses/${claim.id}/submit`, {}),
        403,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
      )
      const read = expectOk(
        await owner.api.get<ExpenseClaimDto>(`${b}/expenses/${claim.id}`)
      )
      expect(read.id).toBe(claim.id)

      await enableHrExpenses(org.id)
      const submitted = expectOk(
        await owner.api.post<ExpenseClaimDto>(
          `${b}/expenses/${claim.id}/submit`,
          {}
        )
      )
      expect(submitted.status).toBe("SUBMITTED")
    })
  })

  /* ------------------------------------------------------------------ Categories */
  describe("expense categories", () => {
    it("creates DRAFT, activates, lists, updates and deletes", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const category = await createCategory(owner, org)
      expect(category.status).toBe("DRAFT")

      const active = await activateCategory(owner, org, category.id)
      expect(active.status).toBe("ACTIVE")

      const listed = expectOk(
        await owner.api.get<ExpenseCategoryOffsetListResponse>(
          `${b}/expense-categories?page=1&pageSize=20`
        )
      )
      expect(listed.total).toBe(1)
      expect(listed.items[0]!.code).toBe(category.code)

      const updated = expectOk(
        await owner.api.patch<ExpenseCategoryDto>(
          `${b}/expense-categories/${category.id}`,
          { json: { nameEn: "Travel updated" } }
        )
      )
      expect(updated.nameEn).toBe("Travel updated")

      const deleted = expectOk(
        await owner.api.delete<DeleteExpenseCategoryResponse>(
          `${b}/expense-categories/${category.id}`
        )
      )
      expect(deleted.id).toBe(category.id)
      expectFailure(
        await owner.api.get(`${b}/expense-categories/${category.id}`),
        404,
        ExpenseErrorCode.HR_EXPENSE_CATEGORY_NOT_FOUND
      )
    })

    it("refuses a duplicate code and a delete while claim lines reference it", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org, { code: "TRAVEL" })
      await activateCategory(owner, org, category.id)
      await createClaim(owner, org, employee.id, category.id)

      expectFailure(
        await owner.api.post(`${b}/expense-categories`, {
          json: { code: "TRAVEL", nameEn: "Travel again", nameAr: "سفر" },
        }),
        409,
        ExpenseErrorCode.HR_EXPENSE_CATEGORY_CODE_CONFLICT
      )
      expectFailure(
        await owner.api.delete(`${b}/expense-categories/${category.id}`),
        409,
        ExpenseErrorCode.HR_EXPENSE_CATEGORY_REFERENCED
      )
    })

    it("pages the options endpoint with a cursor (ACTIVE only by default)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      for (const name of ["Alpha", "Beta", "Gamma"]) {
        const category = await createCategory(owner, org, {
          code: name.toUpperCase(),
          nameEn: name,
        })
        await activateCategory(owner, org, category.id)
      }
      // A DRAFT category never appears in the default options list.
      await createCategory(owner, org, { code: "DRAFT1", nameEn: "Draft one" })

      const first = expectOk(
        await owner.api.get<{
          items: Array<{ id: string; name: string }>
          nextCursor: string | null
        }>(`${b}/expense-categories/options?limit=2`)
      )
      expect(first.items.map((i) => i.name)).toEqual(["Alpha", "Beta"])
      expect(first.nextCursor).not.toBeNull()

      const second = expectOk(
        await owner.api.get<{
          items: Array<{ id: string; name: string }>
          nextCursor: string | null
        }>(
          `${b}/expense-categories/options?limit=2&cursor=${first.nextCursor}`
        )
      )
      expect(second.items.map((i) => i.name)).toEqual(["Gamma"])
      expect(second.nextCursor).toBeNull()

      const searched = expectOk(
        await owner.api.get<{
          items: Array<{ id: string; name: string }>
          nextCursor: string | null
        }>(`${b}/expense-categories/options?search=alp`)
      )
      expect(searched.items.map((i) => i.name)).toEqual(["Alpha"])
    })
  })

  /* ---------------------------------------- Settlement-source options (#2049) */
  describe("settlement-source options", () => {
    type OptionsPage = {
      items: Array<{ id: string; name: string }>
      nextCursor: string | null
    }

    it("pages loan options newest first with a composed label", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const mona = await createEmployee(owner, org, {
        firstNameEn: "Mona",
        lastNameEn: "Adel",
      })
      const rami = await createEmployee(owner, org, {
        firstNameEn: "Rami",
        lastNameEn: "Fahmy",
      })
      const oldest = await createLoan(owner, org, mona.id, {
        principalMinor: "120000",
        purpose: "Emergency loan",
      })
      const middle = await createLoan(owner, org, rami.id, {
        principalMinor: "120050",
        purpose: "Relocation",
      })
      const newest = await createLoan(owner, org, mona.id, {
        principalMinor: "5000",
        purpose: "Medical",
      })

      const first = expectOk(
        await owner.api.get<OptionsPage>(`${b}/loans/options?limit=2`)
      )
      expect(first.items.map((i) => i.id)).toEqual([newest.id, middle.id])
      // The label is composed in SQL: employee, principal with the minor unit
      // trimmed (not `50.0000`), currency, first due date.
      expect(first.items[0]?.name).toBe("Adel Mona — 50 USD — 2026-02-01")
      expect(first.items[1]?.name).toBe("Fahmy Rami — 1200.5 USD — 2026-02-01")
      expect(first.nextCursor).not.toBeNull()

      const second = expectOk(
        await owner.api.get<OptionsPage>(
          `${b}/loans/options?limit=2&cursor=${first.nextCursor}`
        )
      )
      expect(second.items.map((i) => i.id)).toEqual([oldest.id])
      expect(second.nextCursor).toBeNull()

      // Search covers the employee's names and the record's purpose.
      const byName = expectOk(
        await owner.api.get<OptionsPage>(`${b}/loans/options?search=mona`)
      )
      expect(byName.items.map((i) => i.id)).toEqual([newest.id, oldest.id])
      const byPurpose = expectOk(
        await owner.api.get<OptionsPage>(`${b}/loans/options?search=relocation`)
      )
      expect(byPurpose.items.map((i) => i.id)).toEqual([middle.id])

      // Status narrows the picker; a new loan is DRAFT.
      const drafts = expectOk(
        await owner.api.get<OptionsPage>(`${b}/loans/options?status=DRAFT`)
      )
      expect(drafts.items).toHaveLength(3)
      const approved = expectOk(
        await owner.api.get<OptionsPage>(`${b}/loans/options?status=APPROVED`)
      )
      expect(approved.items).toEqual([])
    })

    it("hides a loan whose record or whose employee is soft-deleted", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const kept = await createEmployee(owner, org, {
        firstNameEn: "Nour",
        lastNameEn: "Sami",
      })
      const gone = await createEmployee(owner, org, {
        firstNameEn: "Hany",
        lastNameEn: "Zaki",
      })
      const visible = await createLoan(owner, org, kept.id)
      await createLoan(owner, org, gone.id)
      const deletedLoan = await createLoan(owner, org, kept.id)

      await db
        .update(hrLoans)
        .set({ deletedAt: new Date() })
        .where(eq(hrLoans.id, deletedLoan.id))
      await db
        .update(hrEmployees)
        .set({ deletedAt: new Date() })
        .where(eq(hrEmployees.id, gone.id))

      const page = expectOk(
        await owner.api.get<OptionsPage>(`${b}/loans/options`)
      )
      expect(page.items.map((i) => i.id)).toEqual([visible.id])
    })

    it("pages advance options the same way, labelled with the amount and the request date", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org, {
        firstNameEn: "Salma",
        lastNameEn: "Kamal",
      })
      const older = await createAdvance(owner, org, employee.id, {
        amountMinor: "50000",
        purpose: "Conference travel float",
      })
      const newer = await createAdvance(owner, org, employee.id, {
        amountMinor: "75025",
        purpose: "Site visit",
      })

      const first = expectOk(
        await owner.api.get<OptionsPage>(`${b}/advances/options?limit=1`)
      )
      expect(first.items.map((i) => i.id)).toEqual([newer.id])
      expect(first.items[0]?.name).toMatch(
        /^Kamal Salma — 750\.25 USD — \d{4}-\d{2}-\d{2}$/
      )
      expect(first.nextCursor).not.toBeNull()

      const second = expectOk(
        await owner.api.get<OptionsPage>(
          `${b}/advances/options?limit=1&cursor=${first.nextCursor}`
        )
      )
      expect(second.items.map((i) => i.id)).toEqual([older.id])
      expect(second.items[0]?.name).toMatch(
        /^Kamal Salma — 500 USD — \d{4}-\d{2}-\d{2}$/
      )
      expect(second.nextCursor).toBeNull()

      const byPurpose = expectOk(
        await owner.api.get<OptionsPage>(`${b}/advances/options?search=site`)
      )
      expect(byPurpose.items.map((i) => i.id)).toEqual([newer.id])
    })
  })

  /* ------------------------------------------------------------------ Claims */
  describe("expense claims", () => {
    it("runs the full claim lifecycle and posts the journals", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)

      const claim = await createClaim(owner, org, employee.id, category.id)
      expect(claim.status).toBe("DRAFT")
      expect(claim.totalAmountMinor).toBe("15000")
      expect(claim.lines).toHaveLength(2)

      const updated = expectOk(
        await owner.api.patch<ExpenseClaimDto>(`${b}/expenses/${claim.id}`, {
          json: {
            lines: [
              {
                categoryId: category.id,
                expenseDate: "2026-01-07",
                description: "Hotel",
                amountMinor: "20000",
              },
            ],
          },
        })
      )
      expect(updated.totalAmountMinor).toBe("20000")
      expect(updated.lines).toHaveLength(1)

      const submitted = expectOk(
        await owner.api.post<ExpenseClaimDto>(
          `${b}/expenses/${claim.id}/submit`,
          {}
        )
      )
      expect(submitted.status).toBe("SUBMITTED")

      // The owner requested this claim, so they cannot approve it (H12);
      // approve the seeded one instead and check the journal landed.
      const seededId = await seedSubmittedClaim({
        org,
        employeeId: employee.id,
        lines: [
          {
            categoryId: category.id,
            expenseDate: "2026-01-05",
            description: "Taxi",
            amountMinor: "10000",
          },
        ],
      })
      const decided = expectOk(
        await owner.api.post<DecideExpenseClaimResponse>(
          `${b}/expenses/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      expect(decided.claim.status).toBe("APPROVED")
      const approvalJournals = await journalBySourceId(
        org.id,
        expenseJournalSourceId(`${seededId}:GENERAL_EXPENSES`)
      )
      expect(approvalJournals).toHaveLength(1)

      const reimbursed = expectOk(
        await owner.api.post<ReimburseExpenseClaimResponse>(
          `${b}/expenses/${seededId}/reimburse`,
          { json: { method: "CASH" } }
        )
      )
      expect(reimbursed.claim.status).toBe("REIMBURSED")
      expect(reimbursed.claim.reimbursementMethod).toBe("CASH")
      const reimbursementJournals = await journalBySourceId(
        org.id,
        seededId
      )
      expect(reimbursementJournals.length).toBeGreaterThanOrEqual(1)

      const actions = (
        await db
          .select({ action: organizationActivityLogs.action })
          .from(organizationActivityLogs)
          .where(eq(organizationActivityLogs.orgId, org.id))
      ).map((r) => r.action)
      expect(actions).toContain("hr_expense_claim.approved")
      expect(actions).toContain("hr_expense_claim.reimbursed")
    })

    it("filters the claim list by status, employee, category and expense date", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const first = await createEmployee(owner, org)
      const second = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      await createClaim(owner, org, first.id, category.id)
      await seedSubmittedClaim({
        org,
        employeeId: second.id,
        lines: [
          {
            categoryId: category.id,
            expenseDate: "2026-01-05",
            description: "Taxi",
            amountMinor: "7000",
          },
        ],
      })

      const byStatus = expectOk(
        await owner.api.get<ExpenseClaimOffsetListResponse>(
          `${b}/expenses?status=DRAFT&page=1&pageSize=20`
        )
      )
      expect(byStatus.total).toBe(1)
      const byEmployee = expectOk(
        await owner.api.get<ExpenseClaimOffsetListResponse>(
          `${b}/expenses?employeeId=${second.id}&page=1&pageSize=20`
        )
      )
      expect(byEmployee.total).toBe(1)
      const byCategory = expectOk(
        await owner.api.get<ExpenseClaimOffsetListResponse>(
          `${b}/expenses?categoryId=${category.id}&page=1&pageSize=20`
        )
      )
      expect(byCategory.total).toBe(2)
      const byDate = expectOk(
        await owner.api.get<ExpenseClaimOffsetListResponse>(
          `${b}/expenses?expenseDateFrom=2026-01-06&expenseDateTo=2026-01-06&page=1&pageSize=20`
        )
      )
      expect(byDate.total).toBe(1)
      const noDate = expectOk(
        await owner.api.get<ExpenseClaimOffsetListResponse>(
          `${b}/expenses?expenseDateFrom=2026-02-01&page=1&pageSize=20`
        )
      )
      expect(noDate.total).toBe(0)
    })

    it("refuses self-approval, a second decision and payroll reimbursement", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      const claim = await createClaim(owner, org, employee.id, category.id)
      await expectOk(
        await owner.api.post<ExpenseClaimDto>(
          `${b}/expenses/${claim.id}/submit`,
          {}
        )
      )
      // The owner requested it: approving their own claim is forbidden (H12).
      expectFailure(
        await owner.api.post(`${b}/expenses/${claim.id}/decide`, {
          json: { decision: "APPROVED" },
        }),
        403,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_SELF_APPROVAL
      )

      const seededId = await seedSubmittedClaim({
        org,
        employeeId: employee.id,
        lines: [
          {
            categoryId: category.id,
            expenseDate: "2026-01-05",
            description: "Taxi",
            amountMinor: "10000",
          },
        ],
      })
      await expectOk(
        await owner.api.post<DecideExpenseClaimResponse>(
          `${b}/expenses/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      expectFailure(
        await owner.api.post(`${b}/expenses/${seededId}/decide`, {
          json: { decision: "APPROVED" },
        }),
        409,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_ALREADY_DECIDED
      )
      // AC4: payroll reimbursement is refused until payroll (#469) merges.
      expectFailure(
        await owner.api.post(`${b}/expenses/${seededId}/reimburse`, {
          json: { method: "PAYROLL" },
        }),
        409,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED
      )
    })

    it("rolls the claim back to SUBMITTED when accounting is off (JOURNAL_NOT_POSTED_MODULE_OFF)", async () => {
      // Tenant with hr_expenses on but accounting still locked.
      const { owner, org } = await createUserWithOrganization(t.app)
      await enableHrCore(org.id)
      await enableHrExpenses(org.id)
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      const seededId = await seedSubmittedClaim({
        org,
        employeeId: employee.id,
        lines: [
          {
            categoryId: category.id,
            expenseDate: "2026-01-05",
            description: "Taxi",
            amountMinor: "10000",
          },
        ],
      })
      expectFailure(
        await owner.api.post(`${b}/expenses/${seededId}/decide`, {
          json: { decision: "APPROVED" },
        }),
        403,
        "JOURNAL_NOT_POSTED_MODULE_OFF"
      )
      const read = expectOk(
        await owner.api.get<ExpenseClaimDto>(`${b}/expenses/${seededId}`)
      )
      expect(read.status).toBe("SUBMITTED")
      expect(await journalBySourceId(org.id, expenseJournalSourceId(`${seededId}:GENERAL_EXPENSES`))).toHaveLength(0)
    })

    it("repairs a diverged approved claim via repost-posting, idempotently (#963)", async () => {
      // Accounting off: approval rolls back to SUBMITTED, no journal.
      const { owner, org } = await createUserWithOrganization(t.app)
      await enableHrCore(org.id)
      await enableHrExpenses(org.id)
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      const seededId = await seedSubmittedClaim({
        org,
        employeeId: employee.id,
        lines: [
          {
            categoryId: category.id,
            expenseDate: "2026-01-05",
            description: "Taxi",
            amountMinor: "10000",
          },
        ],
      })
      expectFailure(
        await owner.api.post(`${b}/expenses/${seededId}/decide`, {
          json: { decision: "APPROVED" },
        }),
        403,
        "JOURNAL_NOT_POSTED_MODULE_OFF"
      )
      const rolledBack = expectOk(
        await owner.api.get<ExpenseClaimDto>(`${b}/expenses/${seededId}`)
      )
      expect(rolledBack.status).toBe("SUBMITTED")

      // Accounting on. Simulate the legacy diverged row the repair
      // path exists for: status APPROVED, journal missing.
      await enableAccountingForPosting(org.id)
      await db
        .update(hrExpenseClaims)
        .set({ status: "APPROVED" })
        .where(eq(hrExpenseClaims.id, seededId))

      const sourceId = expenseJournalSourceId(`${seededId}:GENERAL_EXPENSES`)
      expect(await journalBySourceId(org.id, sourceId)).toHaveLength(0)
      await expectOk(
        await owner.api.post<DecideExpenseClaimResponse>(
          `${b}/expenses/${seededId}/repost-posting`,
          { json: {} }
        )
      )
      expect(await journalBySourceId(org.id, sourceId)).toHaveLength(1)
      // Repeat is a duplicate-source success, still exactly one journal.
      await expectOk(
        await owner.api.post<DecideExpenseClaimResponse>(
          `${b}/expenses/${seededId}/repost-posting`,
          { json: {} }
        )
      )
      expect(await journalBySourceId(org.id, sourceId)).toHaveLength(1)
    })

    it("cancels a DRAFT claim (soft-delete) and refuses to cancel a decided one", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      const claim = await createClaim(owner, org, employee.id, category.id)
      const cancelled = expectOk(
        await owner.api.post<CancelExpenseClaimResponse>(
          `${b}/expenses/${claim.id}/cancel`,
          { json: {} }
        )
      )
      expect(cancelled.claim.status).toBe("DRAFT")
      expectFailure(
        await owner.api.get(`${b}/expenses/${claim.id}`),
        404,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND
      )

      const seededId = await seedSubmittedClaim({
        org,
        employeeId: employee.id,
        lines: [
          {
            categoryId: category.id,
            expenseDate: "2026-01-05",
            description: "Taxi",
            amountMinor: "10000",
          },
        ],
      })
      await expectOk(
        await owner.api.post<DecideExpenseClaimResponse>(
          `${b}/expenses/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      expectFailure(
        await owner.api.post(`${b}/expenses/${seededId}/cancel`, { json: {} }),
        409,
        ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE
      )
    })
  })

  /* ------------------------------------------------------------------ Advances */
  describe("employee advances", () => {
    it("runs the full advance lifecycle: give, partial settle, full settle", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)

      const advance = await createAdvance(owner, org, employee.id)
      expect(advance.status).toBe("DRAFT")
      expect(advance.balanceMinor).toBe("50000")

      const seededId = await seedSubmittedAdvance({
        org,
        employeeId: employee.id,
      })
      await expectOk(
        await owner.api.post<DecideExpenseAdvanceResponse>(
          `${b}/advances/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      const given = expectOk(
        await owner.api.post<GiveExpenseAdvanceResponse>(
          `${b}/advances/${seededId}/give`,
          { json: { method: "CASH" } }
        )
      )
      expect(given.advance.status).toBe("GIVEN")
      expect(await journalBySourceId(org.id, seededId)).toHaveLength(1)

      const partial = expectOk(
        await owner.api.post<SettleExpenseAdvanceResponse>(
          `${b}/advances/${seededId}/settle`,
          {
            json: {
              amountMinor: "20000",
              categoryId: category.id,
              expenseDate: "2026-01-10",
              description: "Hotel",
            },
          }
        )
      )
      expect(partial.advance.status).toBe("GIVEN")
      expect(partial.advance.balanceMinor).toBe("30000")
      expect(partial.advance.settledAmountMinor).toBe("20000")

      const full = expectOk(
        await owner.api.post<SettleExpenseAdvanceResponse>(
          `${b}/advances/${seededId}/settle`,
          {
            json: {
              amountMinor: "30000",
              categoryId: category.id,
              expenseDate: "2026-01-12",
              description: "Meals",
            },
          }
        )
      )
      expect(full.advance.status).toBe("SETTLED")
      expect(full.advance.balanceMinor).toBe("0")
    })

    it("refuses a settlement above the remaining balance", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      const seededId = await seedSubmittedAdvance({
        org,
        employeeId: employee.id,
      })
      await expectOk(
        await owner.api.post<DecideExpenseAdvanceResponse>(
          `${b}/advances/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      await expectOk(
        await owner.api.post<GiveExpenseAdvanceResponse>(`${b}/advances/${seededId}/give`, {
          json: { method: "CASH" },
        })
      )
      expectFailure(
        await owner.api.post(`${b}/advances/${seededId}/settle`, {
          json: {
            amountMinor: "50001",
            categoryId: category.id,
            expenseDate: "2026-01-10",
            description: "Too much",
          },
        }),
        409,
        ExpenseErrorCode.HR_ADVANCE_SETTLEMENT_EXCEEDS_BALANCE
      )
    })

    it("recovers the full remaining balance (D-EXP-3)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const seededId = await seedSubmittedAdvance({
        org,
        employeeId: employee.id,
      })
      await expectOk(
        await owner.api.post<DecideExpenseAdvanceResponse>(
          `${b}/advances/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      await expectOk(
        await owner.api.post<GiveExpenseAdvanceResponse>(`${b}/advances/${seededId}/give`, {
          json: { method: "CASH" },
        })
      )
      const recovered = expectOk(
        await owner.api.post<RecoverExpenseAdvanceResponse>(
          `${b}/advances/${seededId}/recover`,
          { json: { method: "BANK" } }
        )
      )
      expect(recovered.advance.status).toBe("RECOVERED")
      const journals = await journalBySourceId(org.id, seededId)
      // Give posted once under the advance id; the recovery posts a
      // second journal under the same source id.
      expect(journals.length).toBeGreaterThanOrEqual(2)
    })
  })

  /* ------------------------------------------------------------------ Loans */
  describe("employee loans", () => {
    it("runs the full loan lifecycle and creates equal installments at approval", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const loan = await createLoan(owner, org, employee.id)
      expect(loan.status).toBe("DRAFT")
      expect(loan.installments).toHaveLength(0)

      const seededId = await seedSubmittedLoan({
        org,
        employeeId: employee.id,
      })
      const decided = expectOk(
        await owner.api.post<DecideExpenseLoanResponse>(
          `${b}/loans/${seededId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      expect(decided.loan.status).toBe("APPROVED")
      expect(decided.loan.installments).toHaveLength(3)
      expect(decided.loan.installments.map((i) => i.amountMinor)).toEqual([
        "40000",
        "40000",
        "40000",
      ])

      const installments = expectOk(
        await owner.api.get<ExpenseLoanInstallmentOffsetListResponse>(
          `${b}/loans/${seededId}/installments?page=1&pageSize=20`
        )
      )
      expect(installments.total).toBe(3)
      expect(installments.items[0]!.status).toBe("PENDING")

      const disbursed = expectOk(
        await owner.api.post<DisburseExpenseLoanResponse>(`${b}/loans/${seededId}/disburse`, {
          json: { method: "BANK" },
        })
      )
      expect(disbursed.loan.status).toBe("DISBURSED")
      expect(disbursed.loan.outstandingMinor).toBe("120000")
      expect(await journalBySourceId(org.id, seededId)).toHaveLength(1)
    })

    it("refuses a loan whose principal cannot fund its installments (422)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      expectFailure(
        await owner.api.post(`${b}/loans`, {
          json: {
            employeeId: employee.id,
            principalMinor: "2",
            installmentCount: 3,
            currency: "USD",
            purpose: "Too small",
            firstDueDate: "2026-02-01",
          },
        }),
        422,
        ExpenseErrorCode.HR_LOAN_INVALID_INSTALLMENTS
      )
    })
  })

  /* ------------------------------------------------------------------ Balances */
  describe("expense balances", () => {
    it("sums open claims, advances and loans for one employee", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)

      // DRAFT claim 15000 (open only).
      await createClaim(owner, org, employee.id, category.id)
      // APPROVED claim 20000 (open + approved-unreimbursed).
      const approvedId = await seedSubmittedClaim({
        org,
        employeeId: employee.id,
        lines: [
          {
            categoryId: category.id,
            expenseDate: "2026-01-05",
            description: "Hotel",
            amountMinor: "20000",
          },
        ],
      })
      await expectOk(
        await owner.api.post<DecideExpenseClaimResponse>(
          `${b}/expenses/${approvedId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      // GIVEN advance 50000, settled 20000 (open 30000).
      const advanceId = await seedSubmittedAdvance({
        org,
        employeeId: employee.id,
      })
      await expectOk(
        await owner.api.post<DecideExpenseAdvanceResponse>(
          `${b}/advances/${advanceId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      await expectOk(
        await owner.api.post<GiveExpenseAdvanceResponse>(`${b}/advances/${advanceId}/give`, {
          json: { method: "CASH" },
        })
      )
      await expectOk(
        await owner.api.post<SettleExpenseAdvanceResponse>(
          `${b}/advances/${advanceId}/settle`,
          {
            json: {
              amountMinor: "20000",
              categoryId: category.id,
              expenseDate: "2026-01-10",
              description: "Hotel",
            },
          }
        )
      )
      // DISBURSED loan 120000, no installments paid yet (open 120000).
      const loanId = await seedSubmittedLoan({
        org,
        employeeId: employee.id,
      })
      await expectOk(
        await owner.api.post<DecideExpenseLoanResponse>(
          `${b}/loans/${loanId}/decide`,
          { json: { decision: "APPROVED" } }
        )
      )
      await expectOk(
        await owner.api.post<DisburseExpenseLoanResponse>(`${b}/loans/${loanId}/disburse`, {
          json: { method: "BANK" },
        })
      )

      const balance = expectOk(
        await owner.api.get<ExpenseEmployeeBalanceDto>(
          `${b}/expense-balances?employeeId=${employee.id}`
        )
      )
      expect(balance.employeeId).toBe(employee.id)
      expect(balance.currency).toBe("USD")
      expect(balance.openClaimsMinor).toBe("35000")
      expect(balance.unreimbursedApprovedMinor).toBe("20000")
      expect(balance.openAdvancesMinor).toBe("30000")
      expect(balance.openLoansMinor).toBe("120000")
    })
  })

  /* ------------------------------------------------------------------ H7 + scope */
  describe("privacy and scope", () => {
    it("leaks no employee PII through any expenses list (H7 matrix)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      const employee = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      await createClaim(owner, org, employee.id, category.id)
      await createAdvance(owner, org, employee.id)
      await createLoan(owner, org, employee.id)

      const claims = await owner.api.get(`${b}/expenses?page=1&pageSize=20`)
      const advances = await owner.api.get(`${b}/advances?page=1&pageSize=20`)
      const loans = await owner.api.get(`${b}/loans?page=1&pageSize=20`)
      const categories = await owner.api.get(
        `${b}/expense-categories?page=1&pageSize=20`
      )
      const balance = await owner.api.get(
        `${b}/expense-balances?employeeId=${employee.id}`
      )
      for (const res of [claims, advances, loans, categories, balance]) {
        const text = JSON.stringify(res.body)
        expect(text).not.toContain("nationalId")
        expect(text).not.toContain("TEST-")
        expect(text).not.toContain("1990-05-01")
      }
    })

    it("owner (all scope) sees every claim in the org (D-EMP-8)", async () => {
      const { owner, org } = await createHrTenant()
      const first = await createEmployee(owner, org)
      const second = await createEmployee(owner, org)
      const category = await createCategory(owner, org)
      await activateCategory(owner, org, category.id)
      await createClaim(owner, org, first.id, category.id)
      await createClaim(owner, org, second.id, category.id)

      const listed = expectOk(
        await owner.api.get<ExpenseClaimOffsetListResponse>(
          `${base(org.id)}/expenses?page=1&pageSize=20`
        )
      )
      expect(listed.total).toBe(2)
    })
  })
})
