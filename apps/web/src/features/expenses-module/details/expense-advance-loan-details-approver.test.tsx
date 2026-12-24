import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

import { resources } from "../../../i18n/resources"
import type { ExpenseAdvanceDto, ExpenseLoanDto } from "../types"
import { APPROVER_PLACEHOLDER, formatApproverName } from "../lib/approver-name"
import {
  ExpenseAdvanceDetailsView,
  type ExpenseAdvanceDetailsViewCopy,
} from "./expense-advance-details-view"
import {
  ExpenseLoanDetailsView,
  type ExpenseLoanDetailsViewCopy,
} from "./expense-loan-details-view"

// #1632: the advance and loan detail views render the approver's display
// name, a readable localized fallback when it cannot be resolved, and the
// empty placeholder before a decision — never the raw `decidedBy` user id,
// the same shape the lists set in #1610.

const APPROVER_USER_ID = "9d1b6f0e-3a4c-4c62-9b9a-5f0d7c2a1b30"
const APPROVER_NAME = "sara"

const notShownEn = resources.en.expenses.table.approverNameNotShown
const notShownAr = resources.ar.expenses.table.approverNameNotShown

let resolved: Record<string, string> = { [APPROVER_USER_ID]: APPROVER_NAME }
const resolveApprover = (userId: string) => resolved[userId] ?? null
const formatApprover = (decidedBy: string | null) =>
  formatApproverName(decidedBy, resolveApprover, notShownEn)

function advance(decidedBy: string | null): ExpenseAdvanceDto {
  return {
    id: "0f8f3a52-5b1e-4b1e-9d33-2f6f0c9a7a11",
    employeeId: "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
    amountMinor: "12550",
    settledAmountMinor: "0",
    balanceMinor: "12550",
    currency: "USD",
    purpose: "Travel",
    status: decidedBy ? "APPROVED" : "SUBMITTED",
    decidedBy,
    decisionNote: null,
  } as unknown as ExpenseAdvanceDto
}

function loan(decidedBy: string | null): ExpenseLoanDto {
  return {
    id: "1a9e4b63-6c2f-4d4e-8e44-3f7f1d8b8b22",
    employeeId: "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
    principalMinor: "50000",
    outstandingMinor: "50000",
    installmentCount: 5,
    firstDueDate: "2027-01-15",
    currency: "USD",
    purpose: "Equipment",
    status: decidedBy ? "APPROVED" : "SUBMITTED",
    decidedBy,
    decisionNote: null,
    installments: [],
  } as unknown as ExpenseLoanDto
}

const advanceCopy: ExpenseAdvanceDetailsViewCopy = {
  backLabel: "Back",
  overviewTitle: "Overview",
  employeeLabel: "Employee",
  amountLabel: "Amount",
  settledLabel: "Settled",
  balanceLabel: "Balance",
  currencyLabel: "Currency",
  purposeLabel: "Purpose",
  statusLabel: "Status",
  decidedByLabel: "Decided by",
  decidedAtLabel: "Decided at",
  decisionNoteLabel: "Decision note",
  givenAtLabel: "Given at",
  settledAtLabel: "Settled at",
  createdLabel: "Created",
  updatedLabel: "Updated",
  unknownEmployee: "Unknown employee",
  getAdvanceStatusLabel: () => "Approved",
  formatMoney: (amountMinor: string, currency: string) =>
    `${amountMinor} ${currency}`,
  formatApprover,
}

const loanCopy: ExpenseLoanDetailsViewCopy = {
  backLabel: "Back",
  overviewTitle: "Overview",
  scheduleTitle: "Schedule",
  tabsLabel: "Tabs",
  tabs: { overview: "Overview", schedule: "Schedule" },
  employeeLabel: "Employee",
  principalLabel: "Principal",
  outstandingLabel: "Outstanding",
  installmentsLabel: "Installments",
  firstDueDateLabel: "First due date",
  currencyLabel: "Currency",
  purposeLabel: "Purpose",
  statusLabel: "Status",
  decidedByLabel: "Decided by",
  decidedAtLabel: "Decided at",
  decisionNoteLabel: "Decision note",
  disbursedAtLabel: "Disbursed at",
  createdLabel: "Created",
  updatedLabel: "Updated",
  installmentPaidAtLabel: "Paid at",
  noSchedule: "No schedule",
  unknownEmployee: "Unknown employee",
  getLoanStatusLabel: () => "Approved",
  getInstallmentStatusLabel: () => "Pending",
  formatDate: () => "15 Dec 2026",
  formatMoney: advanceCopy.formatMoney,
  formatApprover,
}

const advanceView = (decidedBy: string | null) =>
  renderToString(
    <ExpenseAdvanceDetailsView
      advance={advance(decidedBy)}
      isLoading={false}
      copy={advanceCopy}
      statusLabel="Approved"
      employeeName="Mona"
      decidedAt={decidedBy ? "15 Dec 2026" : null}
      givenAt={null}
      settledAt={null}
      createdAt="15 Dec 2026"
      updatedAt="15 Dec 2026"
    />
  )

const loanView = (decidedBy: string | null) =>
  renderToString(
    <ExpenseLoanDetailsView
      loan={loan(decidedBy)}
      isLoading={false}
      copy={loanCopy}
      statusLabel="Approved"
      employeeName="Mona"
      decidedAt={decidedBy ? "15 Dec 2026" : null}
      disbursedAt={null}
      createdAt="15 Dec 2026"
      updatedAt="15 Dec 2026"
    />
  )

describe("the advance and loan detail views", () => {
  it("have a localized fallback in both locales", () => {
    expect(notShownEn).toBeTruthy()
    expect(notShownAr).toBeTruthy()
    expect(notShownAr).not.toBe(notShownEn)
  })

  it.each([
    ["advance detail view", advanceView],
    ["loan detail view", loanView],
  ])("render the approver's name in the %s", (_label, render) => {
    resolved = { [APPROVER_USER_ID]: APPROVER_NAME }
    const html = render(APPROVER_USER_ID)
    expect(html).toContain(APPROVER_NAME)
    expect(html).not.toContain(APPROVER_USER_ID)
  })

  it.each([
    ["advance detail view", advanceView],
    ["loan detail view", loanView],
  ])(
    "render the fallback in the %s when the name is unresolved",
    (_l, render) => {
      resolved = {}
      const html = render(APPROVER_USER_ID)
      expect(html).toContain(notShownEn)
      expect(html).not.toContain(APPROVER_USER_ID)
    }
  )

  it.each([
    ["advance detail view", advanceView],
    ["loan detail view", loanView],
  ])("render the placeholder in the %s before a decision", (_l, render) => {
    resolved = {}
    expect(render(null)).toContain(APPROVER_PLACEHOLDER)
  })
})
