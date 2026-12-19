import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { ExpenseErrorCode } from "@avuny/contracts/expenses"
import type {
  HrAdvance,
  HrEmployee,
  HrExpenseCategory,
  HrExpenseClaim,
  HrExpenseClaimLine,
  HrLoan,
  HrLoanInstallment,
} from "@avuny/db"
import {
  createExpensesService,
  expenseJournalSourceId,
} from "../expenses.service.js"
import {
  createFakeExpensesRepository,
  makeEmployeeRow,
  makeExpenseAdvanceRow,
  makeExpenseCategoryRow,
  makeExpenseClaimLineRow,
  makeExpenseClaimRow,
  makeExpenseLoanInstallmentRow,
  makeExpenseLoanRow,
  FakeAccountingPort,
  FakeActivityLog,
  FakeModuleGate,
  FakePermissionChecker,
  FakeScopeResolver,
} from "../testing.js"

const ACTOR = "actor-1"
const APPROVER = "actor-2"
const MANAGER_USER = "manager-user-1"
const ORG = "org-1"

const travelCategory = makeExpenseCategoryRow()
const mealsCategory = makeExpenseCategoryRow({
  id: "expense-category-2",
  code: "MEALS",
  nameEn: "Meals",
  nameAr: "وجبات",
  expenseMappingKey: "DELIVERY_EXPENSE",
})

type Initial = {
  employees?: HrEmployee[]
  categories?: HrExpenseCategory[]
  claims?: HrExpenseClaim[]
  lines?: HrExpenseClaimLine[]
  advances?: HrAdvance[]
  loans?: HrLoan[]
  installments?: HrLoanInstallment[]
}

function setup(initial: Initial = {}) {
  const repository = createFakeExpensesRepository({
    employees: initial.employees ?? [
      // employee-1 reports to employee-2 (the manager), whose linked
      // user is the manager caller.
      makeEmployeeRow(),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Grace",
        lastNameEn: "Hopper",
        firstNameAr: "غريس",
        lastNameAr: "هوبر",
        nationalId: "TEST-NATIONAL-ID-0002",
        userId: MANAGER_USER,
      }),
    ],
    categories: initial.categories ?? [travelCategory, mealsCategory],
    claims: initial.claims ?? [],
    lines: initial.lines ?? [],
    advances: initial.advances ?? [],
    loans: initial.loans ?? [],
    installments: initial.installments ?? [],
  })
  // employee-1's manager is employee-2 (when the fixture has one).
  if (repository.employees.has("employee-2")) {
    repository.employees.get("employee-1")!.managerId = "employee-2"
  }
  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const scope = new FakeScopeResolver()
  const accounting = new FakeAccountingPort()
  const service = createExpensesService({
    repository,
    permissions,
    activityLog,
    modules,
    accounting,
    scope,
  })
  return {
    service,
    repository,
    permissions,
    activityLog,
    modules,
    scope,
    accounting,
  }
}

const claimLines = [
  {
    categoryId: "expense-category-1",
    expenseDate: "2026-01-05",
    description: "Taxi to the airport",
    amountMinor: "10000",
  },
  {
    categoryId: "expense-category-2",
    expenseDate: "2026-01-06",
    description: "Client dinner",
    amountMinor: "5000",
  },
]

const createClaimInput = {
  employeeId: "employee-1",
  currency: "USD",
  lines: claimLines,
}

/** Create a claim as ACTOR, submit it, return the submitted DTO. */
async function submittedClaim(
  t: ReturnType<typeof setup>,
  input: typeof createClaimInput = createClaimInput
) {
  const created = await t.service.createExpenseClaim(ACTOR, ORG, input)
  expect(created.success).toBe(true)
  if (!created.success) throw new Error("setup: create claim failed")
  const submitted = await t.service.submitExpenseClaim(
    ACTOR,
    ORG,
    created.data.id
  )
  expect(submitted.success).toBe(true)
  if (!submitted.success) throw new Error("setup: submit claim failed")
  return submitted.data
}

/** Create an advance as ACTOR, submit it, return the submitted DTO. */
async function submittedAdvance(
  t: ReturnType<typeof setup>,
  amountMinor = "50000"
) {
  const created = await t.service.createExpenseAdvance(ACTOR, ORG, {
    employeeId: "employee-1",
    amountMinor,
    currency: "USD",
    purpose: "Conference travel float",
  })
  expect(created.success).toBe(true)
  if (!created.success) throw new Error("setup: create advance failed")
  const submitted = await t.service.submitExpenseAdvance(
    ACTOR,
    ORG,
    created.data.id
  )
  expect(submitted.success).toBe(true)
  if (!submitted.success) throw new Error("setup: submit advance failed")
  return submitted.data
}

/** Create a loan as ACTOR, submit it, return the submitted DTO. */
async function submittedLoan(
  t: ReturnType<typeof setup>,
  principalMinor = "120000",
  installmentCount = 3
) {
  const created = await t.service.createExpenseLoan(ACTOR, ORG, {
    employeeId: "employee-1",
    principalMinor,
    installmentCount,
    currency: "USD",
    purpose: "Emergency loan",
    firstDueDate: "2026-02-01",
  })
  expect(created.success).toBe(true)
  if (!created.success) throw new Error("setup: create loan failed")
  const submitted = await t.service.submitExpenseLoan(
    ACTOR,
    ORG,
    created.data.id
  )
  expect(submitted.success).toBe(true)
  if (!submitted.success) throw new Error("setup: submit loan failed")
  return submitted.data
}

describe("expenses service", () => {
  describe("permission before module gate (D-EMP-5)", () => {
    it("returns ROLE_PERMISSION_DENIED when the permission is denied, even with the module off", async () => {
      const t = setup()
      t.permissions.deny("create:hr-expense-claim")
      t.modules.setState("hr_expenses", "disabled")
      const result = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
    })
  })

  describe("module gate", () => {
    it("refuses writes while hr_expenses is off, but reads stay open (H11)", async () => {
      const t = setup()
      const created = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(created.success).toBe(true)
      if (!created.success) throw new Error("setup failed")
      t.modules.setState("hr_expenses", "disabled")
      const write = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(write.success).toBe(false)
      if (write.success) throw new Error("expected failure")
      expect(write.error).toBe(
        ExpenseErrorCode.HR_EXPENSE_CLAIM_MODULE_DISABLED
      )
      const read = await t.service.getExpenseClaim(ACTOR, ORG, created.data.id)
      expect(read.success).toBe(true)
      const list = await t.service.listExpenseClaims(ACTOR, ORG, {
        page: 1,
        pageSize: 10,
      })
      expect(list.success).toBe(true)
    })
  })

  describe("expense categories", () => {
    it("creates a DRAFT category and reads it back", async () => {
      const t = setup({ categories: [] })
      const created = await t.service.createExpenseCategory(ACTOR, ORG, {
        code: "TRAVEL",
        nameEn: "Travel",
        nameAr: "سفر",
        expenseMappingKey: "GENERAL_EXPENSES",
        requiresReceipt: true,
      })
      expect(created.success).toBe(true)
      if (!created.success) throw new Error("expected success")
      expect(created.data.status).toBe("DRAFT")
      expect(created.data.code).toBe("TRAVEL")
      expect(t.activityLog.entries.map((e) => e.action)).toContain(
        "hr_expense_category.created"
      )
    })

    it("refuses a duplicate code (409)", async () => {
      const t = setup()
      const result = await t.service.createExpenseCategory(ACTOR, ORG, {
        code: "TRAVEL",
        nameEn: "Travel again",
        nameAr: "سفر مرة أخرى",
        requiresReceipt: true,
      })
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(
        ExpenseErrorCode.HR_EXPENSE_CATEGORY_CODE_CONFLICT
      )
    })

    it("lists categories and pages the options (ACTIVE only by default)", async () => {
      const t = setup()
      const list = await t.service.listExpenseCategories(ACTOR, ORG, {
        page: 1,
        pageSize: 10,
      })
      expect(list.success).toBe(true)
      if (!list.success) throw new Error("expected success")
      expect(list.data.total).toBe(2)
      const options = await t.service.listExpenseCategoryOptions(ACTOR, ORG, {
        limit: 10,
      })
      expect(options.success).toBe(true)
      if (!options.success) throw new Error("expected success")
      expect(options.data.items).toEqual([
        { id: "expense-category-2", name: "Meals" },
        { id: "expense-category-1", name: "Travel" },
      ])
      expect(options.data.nextCursor).toBeNull()
    })

    it("refuses to delete a category still referenced by claim lines (409)", async () => {
      const t = setup()
      const created = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(created.success).toBe(true)
      const result = await t.service.deleteExpenseCategory(
        ACTOR,
        ORG,
        "expense-category-1"
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(ExpenseErrorCode.HR_EXPENSE_CATEGORY_REFERENCED)
    })

    it("deletes an unreferenced category and logs the deletion", async () => {
      const t = setup()
      const result = await t.service.deleteExpenseCategory(
        ACTOR,
        ORG,
        "expense-category-2"
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.id).toBe("expense-category-2")
      expect(t.activityLog.entries.map((e) => e.action)).toContain(
        "hr_expense_category.deleted"
      )
      const gone = await t.service.getExpenseCategory(
        ACTOR,
        ORG,
        "expense-category-2"
      )
      expect(gone.success).toBe(false)
    })
  })

  describe("expense claims", () => {
    it("creates a DRAFT claim whose total is the sum of its lines, lines embedded", async () => {
      const t = setup()
      const result = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.status).toBe("DRAFT")
      expect(result.data.totalAmountMinor).toBe("15000")
      expect(result.data.lines).toHaveLength(2)
      expect(result.data.lines[0]!.amountMinor).toBe("10000")
      expect(t.activityLog.entries.map((e) => e.action)).toContain(
        "hr_expense_claim.created"
      )
    })

    it("refuses a claim for a missing employee (404) and a missing category (404)", async () => {
      const t = setup()
      const noEmployee = await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-missing",
      })
      expect(noEmployee.success).toBe(false)
      if (noEmployee.success) throw new Error("expected failure")
      expect(noEmployee.error).toBe(
        ExpenseErrorCode.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND
      )
      const noCategory = await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        lines: [
          {
            categoryId: "expense-category-missing",
            expenseDate: "2026-01-05",
            description: "Taxi",
            amountMinor: "1000",
          },
        ],
      })
      expect(noCategory.success).toBe(false)
      if (noCategory.success) throw new Error("expected failure")
      expect(noCategory.error).toBe(
        ExpenseErrorCode.HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND
      )
    })

    it("updates a DRAFT claim and replaces its lines", async () => {
      const t = setup()
      const created = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(created.success).toBe(true)
      if (!created.success) throw new Error("setup failed")
      const updated = await t.service.updateExpenseClaim(
        ACTOR,
        ORG,
        created.data.id,
        {
          lines: [
            {
              categoryId: "expense-category-1",
              expenseDate: "2026-01-07",
              description: "Hotel",
              amountMinor: "20000",
            },
          ],
        }
      )
      expect(updated.success).toBe(true)
      if (!updated.success) throw new Error("expected success")
      expect(updated.data.totalAmountMinor).toBe("20000")
      expect(updated.data.lines).toHaveLength(1)
      expect(updated.data.lines[0]!.description).toBe("Hotel")
    })

    it("refuses to update a submitted claim (409 INVALID_STATE)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      const result = await t.service.updateExpenseClaim(ACTOR, ORG, claim.id, {
        note: "too late",
      })
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE)
    })

    it("submits a DRAFT claim and refuses a second submit", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      expect(claim.status).toBe("SUBMITTED")
      const again = await t.service.submitExpenseClaim(ACTOR, ORG, claim.id)
      expect(again.success).toBe(false)
      if (again.success) throw new Error("expected failure")
      expect(again.error).toBe(ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE)
    })

    it("#1425: a create-only member can submit and cancel their draft claim; neither create nor update is refused", async () => {
      const t = setup()
      const created = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(created.success).toBe(true)
      if (!created.success) throw new Error("create failed")
      // Self-service role: create + list, no update.
      t.permissions.deny("update:hr-expense-claim")
      const submitted = await t.service.submitExpenseClaim(
        ACTOR,
        ORG,
        created.data.id
      )
      expect(submitted.success).toBe(true)
      if (!submitted.success) throw new Error("submit failed")
      expect(submitted.data.status).toBe("SUBMITTED")

      const second = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(second.success).toBe(true)
      if (!second.success) throw new Error("create failed")
      const cancelled = await t.service.cancelExpenseClaim(
        ACTOR,
        ORG,
        second.data.id,
        {}
      )
      expect(cancelled.success).toBe(true)

      const third = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(third.success).toBe(true)
      if (!third.success) throw new Error("create failed")
      t.permissions.deny("create:hr-expense-claim")
      const refused = await t.service.submitExpenseClaim(
        ACTOR,
        ORG,
        third.data.id
      )
      expect(refused.success).toBe(false)
      if (refused.success) throw new Error("expected failure")
      expect(refused.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
    })

    it("refuses self-approval (H12, 403)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      const result = await t.service.decideExpenseClaim(ACTOR, ORG, claim.id, {
        decision: "APPROVED",
      })
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(ExpenseErrorCode.HR_EXPENSE_CLAIM_SELF_APPROVAL)
    })

    it("approves a multi-category claim with one posting per mapping key (D-EXP-7)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.claim.status).toBe("APPROVED")
      expect(t.accounting.posted).toHaveLength(2)
      const [first, second] = t.accounting.posted
      if (first?.event !== "expense_claim_approved")
        throw new Error("expected expense_claim_approved posting")
      if (second?.event !== "expense_claim_approved")
        throw new Error("expected expense_claim_approved posting")
      expect(first.event).toBe("expense_claim_approved")
      expect(first.sourceId).toBe(
        expenseJournalSourceId(`${claim.id}:GENERAL_EXPENSES`)
      )
      expect(first.sourceRef).toBe(claim.id)
      expect(first.amountMinor).toBe("10000")
      expect(first.expenseMappingKey).toBe("GENERAL_EXPENSES")
      expect(second.sourceId).toBe(
        expenseJournalSourceId(`${claim.id}:DELIVERY_EXPENSE`)
      )
      expect(second.amountMinor).toBe("5000")
      expect(second.expenseMappingKey).toBe("DELIVERY_EXPENSE")
      expect(t.activityLog.entries.map((e) => e.action)).toContain(
        "hr_expense_claim.approved"
      )
    })

    it("posts a single event for a single-category claim", async () => {
      const t = setup()
      const claim = await submittedClaim(t, {
        ...createClaimInput,
        lines: [claimLines[0]!],
      })
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(true)
      expect(t.accounting.posted).toHaveLength(1)
      const posted = t.accounting.posted[0]
      if (posted?.event !== "expense_claim_approved")
        throw new Error("expected expense_claim_approved posting")
      expect(posted.sourceId).toBe(
        expenseJournalSourceId(`${claim.id}:GENERAL_EXPENSES`)
      )
      expect(posted.amountMinor).toBe("10000")
    })

    it("resolves a null category mapping key to GENERAL_EXPENSES", async () => {
      const t = setup({
        categories: [makeExpenseCategoryRow({ expenseMappingKey: null })],
      })
      const claim = await submittedClaim(t, {
        ...createClaimInput,
        lines: [claimLines[0]!],
      })
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(true)
      expect(t.accounting.posted).toHaveLength(1)
      const posted = t.accounting.posted[0]
      if (posted?.event !== "expense_claim_approved")
        throw new Error("expected expense_claim_approved posting")
      expect(posted.expenseMappingKey).toBe("GENERAL_EXPENSES")
    })

    it("rolls the claim back to SUBMITTED when accounting is off, surfacing JOURNAL_NOT_POSTED_MODULE_OFF (403)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      t.modules.setState("accounting", "disabled")
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe("JOURNAL_NOT_POSTED_MODULE_OFF")
      expect(t.accounting.posted).toHaveLength(0)
      const read = await t.service.getExpenseClaim(ACTOR, ORG, claim.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("SUBMITTED")
    })

    it("rolls the claim back to SUBMITTED on an unmapped key, surfacing HR_ACCOUNT_MAPPING_MISSING (409)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      t.accounting.failWith(
        "ACCOUNT_MAPPING_MISSING",
        "Account mapping missing for key: GENERAL_EXPENSES"
      )
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(ExpenseErrorCode.HR_ACCOUNT_MAPPING_MISSING)
      expect(result.msg).toContain("GENERAL_EXPENSES")
      const read = await t.service.getExpenseClaim(ACTOR, ORG, claim.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("SUBMITTED")
    })

    it("treats a duplicate-source posting as success (idempotent repost)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      t.accounting.failWith("JOURNAL_ENTRY_DUPLICATE_SOURCE")
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.claim.status).toBe("APPROVED")
    })

    it("surfaces a closed accounting period (409) and rolls the claim back to SUBMITTED", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      t.accounting.failWith("JOURNAL_ENTRY_PERIOD_CLOSED")
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe("JOURNAL_ENTRY_PERIOD_CLOSED")
      const read = await t.service.getExpenseClaim(ACTOR, ORG, claim.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("SUBMITTED")
    })

    it("refuses to decide a decided claim (409 ALREADY_DECIDED)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      const first = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "REJECTED", note: "Not this month" }
      )
      expect(first.success).toBe(true)
      if (!first.success) throw new Error("expected success")
      expect(first.data.claim.status).toBe("REJECTED")
      // A rejected decision logs `hr_expense_claim.updated` (D-LVE-8 precedent).
      expect(
        t.activityLog.entries.some(
          (e) =>
            e.action === "hr_expense_claim.updated" &&
            e.metadata?.decision === "REJECTED"
        )
      ).toBe(true)
      const second = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(second.success).toBe(false)
      if (second.success) throw new Error("expected failure")
      expect(second.error).toBe(
        ExpenseErrorCode.HR_EXPENSE_CLAIM_ALREADY_DECIDED
      )
    })

    it("records a breached approval threshold in the audit metadata but does not refuse (D-EXP-6)", async () => {
      const t = setup({
        categories: [
          makeExpenseCategoryRow({ approvalThresholdMinor: 5000 }),
          mealsCategory,
        ],
      })
      const claim = await submittedClaim(t, {
        ...createClaimInput,
        lines: [claimLines[0]!], // 10000 > 5000 threshold
      })
      const result = await t.service.decideExpenseClaim(
        APPROVER,
        ORG,
        claim.id,
        { decision: "APPROVED" }
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.claim.status).toBe("APPROVED")
      const approved = t.activityLog.entries.find(
        (e) => e.action === "hr_expense_claim.approved"
      )
      expect(approved?.metadata?.thresholdExceeded).toBe(true)
    })

    it("refuses PAYROLL reimbursement until payroll merges (409, AC4)", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      await t.service.decideExpenseClaim(APPROVER, ORG, claim.id, {
        decision: "APPROVED",
      })
      const result = await t.service.reimburseExpenseClaim(
        ACTOR,
        ORG,
        claim.id,
        { method: "PAYROLL" }
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(
        ExpenseErrorCode.HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED
      )
    })

    it("reimburses in cash, posts expense_reimbursement and flips to REIMBURSED", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      await t.service.decideExpenseClaim(APPROVER, ORG, claim.id, {
        decision: "APPROVED",
      })
      t.accounting.posted.length = 0
      const result = await t.service.reimburseExpenseClaim(
        ACTOR,
        ORG,
        claim.id,
        { method: "CASH" }
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.claim.status).toBe("REIMBURSED")
      expect(result.data.claim.reimbursementMethod).toBe("CASH")
      expect(t.accounting.posted).toHaveLength(1)
      const posted = t.accounting.posted[0]
      if (posted?.event !== "expense_reimbursement")
        throw new Error("expected expense_reimbursement posting")
      expect(posted.event).toBe("expense_reimbursement")
      expect(posted.amountMinor).toBe("15000")
      expect(posted.method).toBe("cash")
      expect(t.activityLog.entries.map((e) => e.action)).toContain(
        "hr_expense_claim.reimbursed"
      )
    })
  })

  describe("employee advances", () => {
    it("creates a DRAFT advance whose balance is the full amount", async () => {
      const t = setup()
      const result = await t.service.createExpenseAdvance(ACTOR, ORG, {
        employeeId: "employee-1",
        amountMinor: "50000",
        currency: "USD",
        purpose: "Conference travel float",
      })
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.status).toBe("DRAFT")
      expect(result.data.balanceMinor).toBe("50000")
      expect(t.activityLog.entries.map((e) => e.action)).toContain(
        "hr_advance.created"
      )
    })

    it("gives an approved advance and posts employee_advance_given", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      const result = await t.service.giveExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        {
          method: "CASH",
        }
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.advance.status).toBe("GIVEN")
      expect(t.accounting.posted).toHaveLength(1)
      const posted = t.accounting.posted[0]
      if (posted?.event !== "employee_advance_given")
        throw new Error("expected employee_advance_given posting")
      expect(posted.event).toBe("employee_advance_given")
      expect(posted.amountMinor).toBe("50000")
      expect(posted.method).toBe("cash")
      // Give logs `hr_advance.updated` (D-EXP-2): no dedicated registry action.
      expect(
        t.activityLog.entries.some(
          (e) =>
            e.action === "hr_advance.updated" && e.metadata?.status === "GIVEN"
        )
      ).toBe(true)
    })

    it("settles partially (stays GIVEN) then fully (flips to SETTLED)", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      await t.service.giveExpenseAdvance(ACTOR, ORG, advance.id, {
        method: "BANK",
      })
      const partial = await t.service.settleExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        {
          amountMinor: "20000",
          categoryId: "expense-category-1",
          expenseDate: "2026-01-10",
          description: "Hotel",
        }
      )
      expect(partial.success).toBe(true)
      if (!partial.success) throw new Error("expected success")
      expect(partial.data.advance.status).toBe("GIVEN")
      expect(partial.data.advance.balanceMinor).toBe("30000")
      expect(partial.data.advance.settledAmountMinor).toBe("20000")
      expect(t.accounting.posted).toHaveLength(2)
      const posted = t.accounting.posted[1]
      if (posted?.event !== "employee_advance_settled")
        throw new Error("expected employee_advance_settled posting")
      expect(posted.event).toBe("employee_advance_settled")
      expect(posted.amountMinor).toBe("20000")
      expect(posted.expenseMappingKey).toBe("GENERAL_EXPENSES")
      const full = await t.service.settleExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        {
          amountMinor: "30000",
          categoryId: "expense-category-1",
          expenseDate: "2026-01-12",
          description: "Meals",
        }
      )
      expect(full.success).toBe(true)
      if (!full.success) throw new Error("expected success")
      expect(full.data.advance.status).toBe("SETTLED")
      expect(full.data.advance.balanceMinor).toBe("0")
    })

    it("refuses a settlement above the remaining balance (409)", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      await t.service.giveExpenseAdvance(ACTOR, ORG, advance.id, {
        method: "CASH",
      })
      const result = await t.service.settleExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        {
          amountMinor: "50001",
          categoryId: "expense-category-1",
          expenseDate: "2026-01-10",
          description: "Too much",
        }
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(
        ExpenseErrorCode.HR_ADVANCE_SETTLEMENT_EXCEEDS_BALANCE
      )
    })

    it("recovers the full remaining balance and posts employee_advance_recovered (D-EXP-3)", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      await t.service.giveExpenseAdvance(ACTOR, ORG, advance.id, {
        method: "CASH",
      })
      await t.service.settleExpenseAdvance(ACTOR, ORG, advance.id, {
        amountMinor: "20000",
        categoryId: "expense-category-1",
        expenseDate: "2026-01-10",
        description: "Hotel",
      })
      t.accounting.posted.length = 0
      const result = await t.service.recoverExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        { method: "BANK" }
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.advance.status).toBe("RECOVERED")
      expect(t.accounting.posted).toHaveLength(1)
      const posted = t.accounting.posted[0]
      if (posted?.event !== "employee_advance_recovered")
        throw new Error("expected employee_advance_recovered posting")
      expect(posted.event).toBe("employee_advance_recovered")
      expect(posted.amountMinor).toBe("30000")
      expect(posted.method).toBe("bank")
      const updated = t.activityLog.entries.find(
        (e) =>
          e.action === "hr_advance.updated" &&
          e.metadata?.status === "RECOVERED"
      )
      expect(updated?.metadata?.recoveredAmountMinor).toBe("30000")
    })

    it("marks a GIVEN advance recovered from payroll (no posting)", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      await t.service.giveExpenseAdvance(ACTOR, ORG, advance.id, {
        method: "CASH",
      })
      const result = await t.service.markAdvanceRecovered(
        ACTOR,
        ORG,
        advance.id
      )
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.status).toBe("RECOVERED")
      // The give posted once; the payroll recovery posts nothing.
      expect(
        t.accounting.posted.filter(
          (e) => e.event === "employee_advance_recovered"
        )
      ).toHaveLength(0)
    })
  })

  describe("employee loans", () => {
    it("creates a DRAFT loan with no installments yet", async () => {
      const t = setup()
      const result = await t.service.createExpenseLoan(ACTOR, ORG, {
        employeeId: "employee-1",
        principalMinor: "120000",
        installmentCount: 3,
        currency: "USD",
        purpose: "Emergency loan",
        firstDueDate: "2026-02-01",
      })
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.status).toBe("DRAFT")
      expect(result.data.outstandingMinor).toBe("120000")
      expect(result.data.installments).toHaveLength(0)
    })

    it("refuses a loan whose principal cannot fund its installments (422)", async () => {
      const t = setup()
      const result = await t.service.createExpenseLoan(ACTOR, ORG, {
        employeeId: "employee-1",
        principalMinor: "2",
        installmentCount: 3,
        currency: "USD",
        purpose: "Too small",
        firstDueDate: "2026-02-01",
      })
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(ExpenseErrorCode.HR_LOAN_INVALID_INSTALLMENTS)
    })

    it("creates equal installments at approval, last taking the remainder", async () => {
      const t = setup()
      const loan = await submittedLoan(t, "100", 3)
      const result = await t.service.decideExpenseLoan(APPROVER, ORG, loan.id, {
        decision: "APPROVED",
      })
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.loan.status).toBe("APPROVED")
      expect(result.data.loan.installments).toHaveLength(3)
      expect(result.data.loan.installments.map((i) => i.amountMinor)).toEqual([
        "33",
        "33",
        "34",
      ])
      expect(result.data.loan.installments.map((i) => i.dueDate)).toEqual([
        "2026-02-01",
        "2026-03-01",
        "2026-04-01",
      ])
      expect(t.activityLog.entries.map((e) => e.action)).toContain(
        "hr_loan.approved"
      )
    })

    it("disburses an approved loan and posts employee_loan_disbursed", async () => {
      const t = setup()
      const loan = await submittedLoan(t)
      await t.service.decideExpenseLoan(APPROVER, ORG, loan.id, {
        decision: "APPROVED",
      })
      const result = await t.service.disburseExpenseLoan(ACTOR, ORG, loan.id, {
        method: "BANK",
      })
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.loan.status).toBe("DISBURSED")
      expect(t.accounting.posted).toHaveLength(1)
      const posted = t.accounting.posted[0]
      if (posted?.event !== "employee_loan_disbursed")
        throw new Error("expected employee_loan_disbursed posting")
      expect(posted.event).toBe("employee_loan_disbursed")
      expect(posted.amountMinor).toBe("120000")
      expect(posted.method).toBe("bank")
    })

    it("marks installments paid from payroll and flips the loan to REPAID when all are paid (AC2)", async () => {
      const t = setup()
      const loan = await submittedLoan(t)
      await t.service.decideExpenseLoan(APPROVER, ORG, loan.id, {
        decision: "APPROVED",
      })
      await t.service.disburseExpenseLoan(ACTOR, ORG, loan.id, {
        method: "BANK",
      })
      const read = await t.service.getExpenseLoan(ACTOR, ORG, loan.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      const [first, second, third] = read.data.installments
      if (!first || !second || !third)
        throw new Error("expected three installments")
      const paid1 = await t.service.markLoanInstallmentPaid(
        ACTOR,
        ORG,
        loan.id,
        first.id,
        "payroll-run-1"
      )
      expect(paid1.success).toBe(true)
      if (!paid1.success) throw new Error("expected success")
      expect(paid1.data.status).toBe("DISBURSED")
      expect(paid1.data.outstandingMinor).toBe("80000")
      await t.service.markLoanInstallmentPaid(
        ACTOR,
        ORG,
        loan.id,
        second.id,
        "payroll-run-2"
      )
      const paid3 = await t.service.markLoanInstallmentPaid(
        ACTOR,
        ORG,
        loan.id,
        third.id,
        "payroll-run-3"
      )
      expect(paid3.success).toBe(true)
      if (!paid3.success) throw new Error("expected success")
      expect(paid3.data.status).toBe("REPAID")
      expect(paid3.data.outstandingMinor).toBe("0")
      // Payroll marks post nothing to accounting.
      expect(
        t.accounting.posted.filter((e) => e.event === "employee_loan_disbursed")
      ).toHaveLength(1)
    })

    it("refuses to mark an installment paid before the loan is disbursed", async () => {
      const t = setup()
      const loan = await submittedLoan(t)
      await t.service.decideExpenseLoan(APPROVER, ORG, loan.id, {
        decision: "APPROVED",
      })
      const read = await t.service.getExpenseLoan(ACTOR, ORG, loan.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      const result = await t.service.markLoanInstallmentPaid(
        ACTOR,
        ORG,
        loan.id,
        read.data.installments[0]!.id,
        "payroll-run-1"
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(ExpenseErrorCode.HR_LOAN_INVALID_STATE)
    })
  })

  describe("employee balances", () => {
    it("sums open claims, approved-unreimbursed claims, open advances and open loans", async () => {
      const t = setup()
      // DRAFT claim 15000 (open only).
      await t.service.createExpenseClaim(ACTOR, ORG, createClaimInput)
      // APPROVED claim 20000 (open + approved-unreimbursed).
      const approved = await submittedClaim(t, {
        ...createClaimInput,
        lines: [
          {
            categoryId: "expense-category-1",
            expenseDate: "2026-01-05",
            description: "Hotel",
            amountMinor: "20000",
          },
        ],
      })
      await t.service.decideExpenseClaim(APPROVER, ORG, approved.id, {
        decision: "APPROVED",
      })
      // GIVEN advance 50000, settled 20000 (open 30000).
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      await t.service.giveExpenseAdvance(ACTOR, ORG, advance.id, {
        method: "CASH",
      })
      await t.service.settleExpenseAdvance(ACTOR, ORG, advance.id, {
        amountMinor: "20000",
        categoryId: "expense-category-1",
        expenseDate: "2026-01-10",
        description: "Hotel",
      })
      // DISBURSED loan 120000, one installment paid (outstanding 80000).
      const loan = await submittedLoan(t)
      await t.service.decideExpenseLoan(APPROVER, ORG, loan.id, {
        decision: "APPROVED",
      })
      await t.service.disburseExpenseLoan(ACTOR, ORG, loan.id, {
        method: "BANK",
      })
      const read = await t.service.getExpenseLoan(ACTOR, ORG, loan.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      await t.service.markLoanInstallmentPaid(
        ACTOR,
        ORG,
        loan.id,
        read.data.installments[0]!.id,
        "payroll-run-1"
      )
      const result = await t.service.getExpenseEmployeeBalance(ACTOR, ORG, {
        employeeId: "employee-1",
      })
      expect(result.success).toBe(true)
      if (!result.success) throw new Error("expected success")
      expect(result.data.employeeId).toBe("employee-1")
      expect(result.data.currency).toBe("USD")
      expect(result.data.openClaimsMinor).toBe("35000")
      expect(result.data.unreimbursedApprovedMinor).toBe("20000")
      expect(result.data.openAdvancesMinor).toBe("30000")
      expect(result.data.openLoansMinor).toBe("80000")
    })

    it("returns 404 for a missing employee and hides an out-of-scope employee", async () => {
      const t = setup()
      const missing = await t.service.getExpenseEmployeeBalance(ACTOR, ORG, {
        employeeId: "employee-missing",
      })
      expect(missing.success).toBe(false)
      if (missing.success) throw new Error("expected failure")
      expect(missing.error).toBe(
        ExpenseErrorCode.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND
      )
      t.permissions.deny("read_all:hr-expense-claim")
      t.scope.setScope("own", "employee-1")
      const hidden = await t.service.getExpenseEmployeeBalance(ACTOR, ORG, {
        employeeId: "employee-2",
      })
      expect(hidden.success).toBe(false)
      if (hidden.success) throw new Error("expected failure")
      expect(hidden.error).toBe(ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND)
    })
  })

  describe("scope (D-EMP-8)", () => {
    it("an 'own' actor lists only their own claims and cannot create for others", async () => {
      const t = setup()
      await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-1",
      })
      await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-2",
      })
      t.permissions.deny("read_all:hr-expense-claim")
      t.scope.setScope("own", "employee-1")
      const list = await t.service.listExpenseClaims(ACTOR, ORG, {
        page: 1,
        pageSize: 10,
      })
      expect(list.success).toBe(true)
      if (!list.success) throw new Error("expected success")
      expect(list.data.total).toBe(1)
      expect(list.data.items[0]!.employeeId).toBe("employee-1")
      const forbidden = await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-2",
      })
      expect(forbidden.success).toBe(false)
      if (forbidden.success) throw new Error("expected failure")
      expect(forbidden.error).toBe(ExpenseErrorCode.HR_EXPENSE_CLAIM_FORBIDDEN)
    })

    it("a scoped actor with no linked employee row sees nothing (AC4)", async () => {
      const t = setup()
      await t.service.createExpenseClaim(ACTOR, ORG, createClaimInput)
      t.permissions.deny("read_all:hr-expense-claim")
      t.scope.setScope("own", null)
      const list = await t.service.listExpenseClaims(ACTOR, ORG, {
        page: 1,
        pageSize: 10,
      })
      expect(list.success).toBe(true)
      if (!list.success) throw new Error("expected success")
      expect(list.data.total).toBe(0)
    })

    it("a 'direct-reports' actor sees their own rows plus their reports'", async () => {
      const t = setup()
      const mine = await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-2",
      })
      const report = await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-1",
      })
      expect(mine.success).toBe(true)
      expect(report.success).toBe(true)
      t.permissions.deny("read_all:hr-expense-claim")
      t.scope.setScope("direct-reports", "employee-2")
      const list = await t.service.listExpenseClaims(ACTOR, ORG, {
        page: 1,
        pageSize: 10,
      })
      expect(list.success).toBe(true)
      if (!list.success) throw new Error("expected success")
      expect(list.data.total).toBe(2)
    })

    it("read_all bypasses the resolver even for a scoped actor", async () => {
      const t = setup()
      await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-1",
      })
      await t.service.createExpenseClaim(ACTOR, ORG, {
        ...createClaimInput,
        employeeId: "employee-2",
      })
      // read_all:hr-expense-claim is allowed by default: the resolver
      // is bypassed and the actor sees everything.
      t.scope.setScope("own", "employee-1")
      const list = await t.service.listExpenseClaims(ACTOR, ORG, {
        page: 1,
        pageSize: 10,
      })
      expect(list.success).toBe(true)
      if (!list.success) throw new Error("expected success")
      expect(list.data.total).toBe(2)
    })
  })

  describe("canDisable", () => {
    it("reports draft and pending blockers as data with fix links", async () => {
      const t = setup()
      await t.service.createExpenseClaim(ACTOR, ORG, createClaimInput)
      await submittedAdvance(t)
      await t.service.createExpenseLoan(ACTOR, ORG, {
        employeeId: "employee-1",
        principalMinor: "120000",
        installmentCount: 3,
        currency: "USD",
        purpose: "Emergency loan",
        firstDueDate: "2026-02-01",
      })
      const result = await t.service.canDisable(ORG)
      expect(result.allowed).toBe(false)
      expect(result.blockers.map((b) => b.code)).toEqual([
        "HR_EXPENSE_HAS_DRAFT_CLAIMS",
        "HR_EXPENSE_HAS_PENDING_ADVANCES",
        "HR_EXPENSE_HAS_DRAFT_LOANS",
      ])
      expect(result.blockers[0]!.link).toBe("/hr/expenses?status=DRAFT")
      expect(result.blockers[0]!.howMany).toBe(1)
    })

    it("allows disabling when nothing is open", async () => {
      const t = setup()
      const result = await t.service.canDisable(ORG)
      expect(result.allowed).toBe(true)
      expect(result.blockers).toEqual([])
    })
  })

  describe("cancel", () => {
    it("soft-deletes a DRAFT claim and logs the cancellation as an update", async () => {
      const t = setup()
      const created = await t.service.createExpenseClaim(
        ACTOR,
        ORG,
        createClaimInput
      )
      expect(created.success).toBe(true)
      if (!created.success) throw new Error("setup failed")
      const cancelled = await t.service.cancelExpenseClaim(
        ACTOR,
        ORG,
        created.data.id,
        {}
      )
      expect(cancelled.success).toBe(true)
      if (!cancelled.success) throw new Error("expected success")
      const gone = await t.service.getExpenseClaim(ACTOR, ORG, created.data.id)
      expect(gone.success).toBe(false)
      if (gone.success) throw new Error("expected failure")
      expect(gone.error).toBe(ExpenseErrorCode.HR_EXPENSE_CLAIM_NOT_FOUND)
      expect(
        t.activityLog.entries.some(
          (e) =>
            e.action === "hr_expense_claim.updated" &&
            e.metadata?.status === "CANCELLED"
        )
      ).toBe(true)
    })

    it("refuses to cancel a decided claim", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      await t.service.decideExpenseClaim(APPROVER, ORG, claim.id, {
        decision: "APPROVED",
      })
      const result = await t.service.cancelExpenseClaim(
        ACTOR,
        ORG,
        claim.id,
        {}
      )
      expect(result.success).toBe(false)
      if (result.success) throw new Error("expected failure")
      expect(result.error).toBe(ExpenseErrorCode.HR_EXPENSE_CLAIM_INVALID_STATE)
    })
  })

  describe("posting failure rollback and repair (#963)", () => {
    it("reimburse failure leaves the claim APPROVED, then retry succeeds", async () => {
      const t = setup()
      const claim = await submittedClaim(t)
      await t.service.decideExpenseClaim(APPROVER, ORG, claim.id, {
        decision: "APPROVED",
      })
      t.accounting.failWith("ACCOUNT_MAPPING_MISSING", "missing key")
      const result = await t.service.reimburseExpenseClaim(
        ACTOR,
        ORG,
        claim.id,
        {
          method: "CASH",
        }
      )
      expect(result.success).toBe(false)
      const read = await t.service.getExpenseClaim(ACTOR, ORG, claim.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("APPROVED")
      expect(read.data.reimbursedAt).toBeNull()
      t.accounting.failWith(null)
      const retry = await t.service.reimburseExpenseClaim(
        ACTOR,
        ORG,
        claim.id,
        {
          method: "CASH",
        }
      )
      expect(retry.success).toBe(true)
      if (!retry.success) throw new Error("expected success")
      expect(retry.data.claim.status).toBe("REIMBURSED")
    })

    it("give failure leaves the advance APPROVED", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      t.accounting.failWith("ACCOUNT_MAPPING_MISSING", "missing key")
      const result = await t.service.giveExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        {
          method: "CASH",
        }
      )
      expect(result.success).toBe(false)
      const read = await t.service.getExpenseAdvance(ACTOR, ORG, advance.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("APPROVED")
      expect(read.data.givenAt).toBeNull()
    })

    it("settle failure leaves settled amount unchanged, retry settles once", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      await t.service.giveExpenseAdvance(ACTOR, ORG, advance.id, {
        method: "CASH",
      })
      t.accounting.failWith("ACCOUNT_MAPPING_MISSING", "missing key")
      const input = {
        amountMinor: "50000",
        categoryId: "expense-category-1",
        expenseDate: "2026-01-10",
        description: "Hotel",
      }
      const result = await t.service.settleExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        input
      )
      expect(result.success).toBe(false)
      const read = await t.service.getExpenseAdvance(ACTOR, ORG, advance.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("GIVEN")
      expect(read.data.settledAmountMinor).toBe("0")
      t.accounting.failWith(null)
      const retry = await t.service.settleExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        input
      )
      expect(retry.success).toBe(true)
      if (!retry.success) throw new Error("expected success")
      expect(retry.data.advance.status).toBe("SETTLED")
      expect(retry.data.advance.settledAmountMinor).toBe("50000")
    })

    it("recover failure leaves the advance GIVEN", async () => {
      const t = setup()
      const advance = await submittedAdvance(t)
      await t.service.decideExpenseAdvance(APPROVER, ORG, advance.id, {
        decision: "APPROVED",
      })
      await t.service.giveExpenseAdvance(ACTOR, ORG, advance.id, {
        method: "CASH",
      })
      t.accounting.failWith("ACCOUNT_MAPPING_MISSING", "missing key")
      const result = await t.service.recoverExpenseAdvance(
        ACTOR,
        ORG,
        advance.id,
        { method: "BANK" }
      )
      expect(result.success).toBe(false)
      const read = await t.service.getExpenseAdvance(ACTOR, ORG, advance.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("GIVEN")
    })

    it("disburse failure leaves the loan APPROVED", async () => {
      const t = setup()
      const loan = await submittedLoan(t)
      await t.service.decideExpenseLoan(APPROVER, ORG, loan.id, {
        decision: "APPROVED",
      })
      t.accounting.failWith("ACCOUNT_MAPPING_MISSING", "missing key")
      const result = await t.service.disburseExpenseLoan(ACTOR, ORG, loan.id, {
        method: "BANK",
      })
      expect(result.success).toBe(false)
      const read = await t.service.getExpenseLoan(ACTOR, ORG, loan.id)
      expect(read.success).toBe(true)
      if (!read.success) throw new Error("expected success")
      expect(read.data.status).toBe("APPROVED")
      expect(read.data.disbursedAt).toBeNull()
    })

    it("repairs diverged claim, advance and loan rows by reposting", async () => {
      const t = setup({
        claims: [
          makeExpenseClaimRow({
            id: "claim-diverged",
            status: "REIMBURSED",
            requestedBy: ACTOR,
            decidedBy: APPROVER,
            reimbursementMethod: "CASH",
          }),
        ],
        lines: [
          makeExpenseClaimLineRow({
            id: "line-diverged",
            claimId: "claim-diverged",
          }),
        ],
        advances: [
          makeExpenseAdvanceRow({
            id: "advance-diverged",
            status: "RECOVERED",
            settledAmountMinor: 20000,
            requestedBy: ACTOR,
          }),
        ],
        loans: [
          makeExpenseLoanRow({
            id: "loan-diverged",
            status: "DISBURSED",
            requestedBy: ACTOR,
          }),
        ],
      })
      const claim = await t.service.repostExpenseClaimPosting(
        APPROVER,
        ORG,
        "claim-diverged",
        { paymentAccountId: "00000000-0000-4000-8000-000000000001" }
      )
      expect(claim.success).toBe(true)
      const advance = await t.service.repostExpenseAdvancePosting(
        ACTOR,
        ORG,
        "advance-diverged",
        {
          method: "CASH",
          settlementAmountMinor: "20000",
          settlementCategoryId: "expense-category-1",
          settledTotalAfterMinor: "20000",
        }
      )
      expect(advance.success).toBe(true)
      const loan = await t.service.repostExpenseLoanPosting(
        ACTOR,
        ORG,
        "loan-diverged",
        { method: "BANK" }
      )
      expect(loan.success).toBe(true)
      expect(t.accounting.posted.map((e) => e.event)).toEqual([
        "expense_claim_approved",
        "expense_reimbursement",
        "employee_advance_given",
        "employee_advance_settled",
        "employee_advance_recovered",
        "employee_loan_disbursed",
      ])
    })
  })
})

describe("#1401 option B: request_change:hr-self on own row", () => {
  it("Employee-only actor files own expense claim; another row and scope_all widening refused", async () => {
    const t = setup()
    t.permissions.deny("create:hr-expense-claim")
    t.permissions.deny("read_all:hr-expense-claim")
    t.scope.setScope("own", "employee-1")
    const own = await t.service.createExpenseClaim(ACTOR, ORG, createClaimInput)
    expect(own.success).toBe(true)
    const other = await t.service.createExpenseClaim(ACTOR, ORG, {
      ...createClaimInput,
      employeeId: "employee-2",
    })
    expect(other.success).toBe(false)
    t.scope.setScope("all", "employee-1")
    const widened = await t.service.createExpenseClaim(ACTOR, ORG, {
      ...createClaimInput,
      employeeId: "employee-2",
    })
    expect(widened.success).toBe(false)
  })
})

describe("#1837: request_change:hr-self submits/cancels own expense claim", () => {
  it("Employee-only actor submits and cancels own claim; another row and scope_all widening refused", async () => {
    const t = setup()
    const own = await t.service.createExpenseClaim(ACTOR, ORG, createClaimInput)
    expect(own.success).toBe(true)
    if (!own.success) throw new Error("create failed")
    const other = await t.service.createExpenseClaim(ACTOR, ORG, {
      ...createClaimInput,
      employeeId: "employee-2",
    })
    expect(other.success).toBe(true)
    if (!other.success) throw new Error("create failed")
    // Shipped Employee shape: request_change only, no create/update.
    t.permissions.deny("create:hr-expense-claim")
    t.permissions.deny("update:hr-expense-claim")
    t.permissions.deny("read_all:hr-expense-claim")
    t.scope.setScope("own", "employee-1")
    const submitted = await t.service.submitExpenseClaim(ACTOR, ORG, own.data.id)
    expect(submitted.success).toBe(true)
    if (!submitted.success) throw new Error("submit failed")
    expect(submitted.data.status).toBe("SUBMITTED")
    const cancelled = await t.service.cancelExpenseClaim(
      ACTOR,
      ORG,
      own.data.id,
      {}
    )
    expect(cancelled.success).toBe(true)
    // Another employee's row: refused even with scope_all.
    t.scope.setScope("all", "employee-1")
    const otherSubmit = await t.service.submitExpenseClaim(
      ACTOR,
      ORG,
      other.data.id
    )
    expect(otherSubmit.success).toBe(false)
    const otherCancel = await t.service.cancelExpenseClaim(
      ACTOR,
      ORG,
      other.data.id,
      {}
    )
    expect(otherCancel.success).toBe(false)
    expect(t.repository.claims.get(other.data.id)?.status).toBe("DRAFT")
  })

  it("without request_change:hr-self submit and cancel of own claim are refused", async () => {
    const t = setup()
    const own = await t.service.createExpenseClaim(ACTOR, ORG, createClaimInput)
    expect(own.success).toBe(true)
    if (!own.success) throw new Error("create failed")
    t.permissions.deny("create:hr-expense-claim")
    t.permissions.deny("update:hr-expense-claim")
    t.permissions.deny("request_change:hr-self")
    t.scope.setScope("own", "employee-1")
    const submitted = await t.service.submitExpenseClaim(ACTOR, ORG, own.data.id)
    expect(submitted.success).toBe(false)
    const cancelled = await t.service.cancelExpenseClaim(
      ACTOR,
      ORG,
      own.data.id,
      {}
    )
    expect(cancelled.success).toBe(false)
    expect(t.repository.claims.get(own.data.id)?.status).toBe("DRAFT")
  })
})
