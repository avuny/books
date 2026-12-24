import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactElement } from "react"

import { resources } from "../../../i18n/resources"
import type { ExpenseAdvanceDto, ExpenseLoanDto } from "../types"
import { APPROVER_PLACEHOLDER, formatApproverName } from "../lib/approver-name"
import { createExpenseAdvanceColumns } from "./expense-advance-columns"
import {
  ExpenseAdvanceMobileCard,
  type ExpenseAdvanceMobileCardCopy,
} from "./expense-advance-mobile-card"
import { createExpenseLoanColumns } from "./expense-loan-columns"
import {
  ExpenseLoanMobileCard,
  type ExpenseLoanMobileCardCopy,
} from "./expense-loan-mobile-card"

// #1610: the advance and loan lists render the approver's display name, a
// readable localized fallback when it cannot be resolved, and the empty
// placeholder before a decision — never the raw `decidedBy` user id, the
// same shape the claims list set in #1607.

const APPROVER_USER_ID = "9d1b6f0e-3a4c-4c62-9b9a-5f0d7c2a1b30"
const APPROVER_NAME = "sara"

const notShownEn = resources.en.expenses.table.approverNameNotShown

let resolved: Record<string, string> = { [APPROVER_USER_ID]: APPROVER_NAME }
const resolveApprover = (userId: string) => resolved[userId] ?? null
const formatApprover = (decidedBy: string | null) =>
  formatApproverName(decidedBy, resolveApprover, notShownEn)

const sharedCopy = {
  decidedBy: "Decided by",
  created: "Created",
  actions: "Actions",
  actionsFor: (name: string) => `Actions for ${name}`,
  formatDate: () => "15 Dec 2026",
  formatMoney: (amountMinor: string, currency: string) =>
    `${amountMinor} ${currency}`,
  getEmployeeName: () => "Mona",
  unknownEmployee: "Unknown employee",
  formatApprover,
}

function advance(decidedBy: string | null): ExpenseAdvanceDto {
  return {
    id: "0f8f3a52-5b1e-4b1e-9d33-2f6f0c9a7a11",
    employeeId: "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
    amountMinor: "12550",
    balanceMinor: "12550",
    currency: "USD",
    status: decidedBy ? "APPROVED" : "SUBMITTED",
    decidedBy,
    createdAt: "2026-12-15T12:00:00.000Z",
  } as unknown as ExpenseAdvanceDto
}

function loan(decidedBy: string | null): ExpenseLoanDto {
  return {
    id: "1a9e4b63-6c2f-4d4e-8e44-3f7f1d8b8b22",
    employeeId: "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
    principalMinor: "50000",
    outstandingMinor: "50000",
    installmentCount: 5,
    currency: "USD",
    status: decidedBy ? "APPROVED" : "SUBMITTED",
    decidedBy,
    createdAt: "2026-12-15T12:00:00.000Z",
  } as unknown as ExpenseLoanDto
}

const advanceColumnsCopy = {
  employee: "Employee",
  amount: "Amount",
  balance: "Balance",
  status: "Status",
  getAdvanceStatusLabel: () => "Approved",
  ...sharedCopy,
}

const loanColumnsCopy = {
  employee: "Employee",
  principal: "Principal",
  outstanding: "Outstanding",
  installments: "Installments",
  status: "Status",
  getLoanStatusLabel: () => "Approved",
  ...sharedCopy,
}

const advanceCardCopy: ExpenseAdvanceMobileCardCopy = {
  amountLabel: "Amount",
  balanceLabel: "Balance",
  decidedByLabel: sharedCopy.decidedBy,
  createdLabel: sharedCopy.created,
  getAdvanceStatusLabel: advanceColumnsCopy.getAdvanceStatusLabel,
  formatDate: sharedCopy.formatDate,
  formatMoney: sharedCopy.formatMoney,
  getEmployeeName: sharedCopy.getEmployeeName,
  unknownEmployee: sharedCopy.unknownEmployee,
  formatApprover,
}

const loanCardCopy: ExpenseLoanMobileCardCopy = {
  principalLabel: "Principal",
  outstandingLabel: "Outstanding",
  installmentsLabel: "Installments",
  decidedByLabel: sharedCopy.decidedBy,
  createdLabel: sharedCopy.created,
  getLoanStatusLabel: loanColumnsCopy.getLoanStatusLabel,
  formatDate: sharedCopy.formatDate,
  formatMoney: sharedCopy.formatMoney,
  getEmployeeName: sharedCopy.getEmployeeName,
  unknownEmployee: sharedCopy.unknownEmployee,
  formatApprover,
}

function decidedByCell<Row>(
  columns: { accessorKey?: unknown; cell?: unknown }[],
  row: Row,
  list: string
): string {
  const column = columns.find(
    (candidate) => candidate.accessorKey === "decidedBy"
  )
  if (!column?.cell) throw new Error(`the ${list} list has no decided-by cell`)
  const render = column.cell as unknown as (context: {
    row: { original: Row }
  }) => ReactElement
  return renderToString(render({ row: { original: row } }))
}

const advanceCell = (decidedBy: string | null) =>
  decidedByCell(
    createExpenseAdvanceColumns({
      copy: advanceColumnsCopy,
      getActions: () => [],
    }),
    advance(decidedBy),
    "advance"
  )

const loanCell = (decidedBy: string | null) =>
  decidedByCell(
    createExpenseLoanColumns({ copy: loanColumnsCopy, getActions: () => [] }),
    loan(decidedBy),
    "loan"
  )

const advanceCard = (decidedBy: string | null) =>
  renderToString(
    <ExpenseAdvanceMobileCard
      advance={advance(decidedBy)}
      copy={advanceCardCopy}
      actions={[]}
      actionsTriggerLabel="Actions for Mona"
    />
  )

const loanCard = (decidedBy: string | null) =>
  renderToString(
    <ExpenseLoanMobileCard
      loan={loan(decidedBy)}
      copy={loanCardCopy}
      actions={[]}
      actionsTriggerLabel="Actions for Mona"
    />
  )

describe("the advance and loan lists and mobile cards", () => {
  it.each([
    ["advance desktop cell", advanceCell],
    ["loan desktop cell", loanCell],
    ["advance mobile card", advanceCard],
    ["loan mobile card", loanCard],
  ])("render the approver's name in the %s", (_label, render) => {
    resolved = { [APPROVER_USER_ID]: APPROVER_NAME }
    const html = render(APPROVER_USER_ID)
    expect(html).toContain(APPROVER_NAME)
    expect(html).not.toContain(APPROVER_USER_ID)
  })

  it.each([
    ["advance desktop cell", advanceCell],
    ["loan desktop cell", loanCell],
    ["advance mobile card", advanceCard],
    ["loan mobile card", loanCard],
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
    ["advance desktop cell", advanceCell],
    ["loan desktop cell", loanCell],
    ["advance mobile card", advanceCard],
    ["loan mobile card", loanCard],
  ])("render the placeholder in the %s before a decision", (_l, render) => {
    resolved = {}
    expect(render(null)).toContain(APPROVER_PLACEHOLDER)
  })
})
