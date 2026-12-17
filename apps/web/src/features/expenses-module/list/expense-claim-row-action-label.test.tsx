import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactElement } from "react"

import { resources } from "../../../i18n/resources"
import type { ExpenseClaimDto } from "../types"
import { formatClaimEmployeeName } from "../lib/claim-employee-name"
import { createExpenseClaimColumns } from "./expense-claim-columns"
import {
  ExpenseClaimMobileCard,
  type ExpenseClaimMobileCardCopy,
} from "./expense-claim-mobile-card"

// #1611: the claim list's row-action labels name the employee by resolved
// name or the localized `unknownEmployee` copy — never the raw employee
// id a screen reader would read out. Both label paths are pinned: the
// desktop actions column's trigger label and the mobile card's actions
// label (built from the same `formatClaimEmployeeName` the list's
// `describeClaim` calls).

const EMPLOYEE_ID = "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"
const EMPLOYEE_NAME = "Mona"

const unknownEn = resources.en.expenses.table.unknownEmployee
const unknownAr = resources.ar.expenses.table.unknownEmployee
const actionsForEn = resources.en.expenses.table.actionsFor

let resolved: Record<string, string> = { [EMPLOYEE_ID]: EMPLOYEE_NAME }
const resolveEmployee = (employeeId: string) => resolved[employeeId] ?? null

function claim(): ExpenseClaimDto {
  return {
    id: "0f8f3a52-5b1e-4b1e-9d33-2f6f0c9a7a11",
    orgId: "5b3c1d2e-6a7f-4c8b-9d0e-1f2a3b4c5d6e",
    employeeId: EMPLOYEE_ID,
    currency: "USD",
    totalAmountMinor: "12550",
    status: "SUBMITTED",
    lines: [],
    note: null,
    requestedBy: "c2b3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    reimbursedAt: null,
    reimbursementMethod: null,
    createdAt: "2026-12-15T12:00:00.000Z",
    updatedAt: "2026-12-15T13:00:00.000Z",
    deletedAt: null,
  }
}

const columnsCopy = {
  employee: "Employee",
  total: "Total",
  lines: "Lines",
  status: "Status",
  decidedBy: "Decided by",
  created: "Created",
  actions: "Actions",
  actionsFor: (name: string) => actionsForEn.replace("{name}", name),
  getClaimStatusLabel: () => "Submitted",
  formatDate: () => "15 Dec 2026",
  formatMoney: (amountMinor: string, currency: string) =>
    `${amountMinor} ${currency}`,
  getEmployeeName: resolveEmployee,
  unknownEmployee: unknownEn,
  formatApprover: () => "—",
}

const cardCopy: ExpenseClaimMobileCardCopy = {
  totalLabel: columnsCopy.total,
  linesLabel: columnsCopy.lines,
  decidedByLabel: columnsCopy.decidedBy,
  createdLabel: columnsCopy.created,
  getClaimStatusLabel: columnsCopy.getClaimStatusLabel,
  formatDate: columnsCopy.formatDate,
  formatMoney: columnsCopy.formatMoney,
  getEmployeeName: resolveEmployee,
  unknownEmployee: unknownEn,
  formatApprover: columnsCopy.formatApprover,
}

function desktopActionsCell(): string {
  const column = createExpenseClaimColumns({
    copy: columnsCopy,
    getActions: () => [
      { id: "view", label: "View", onSelect: () => undefined },
    ],
  }).find((candidate) => candidate.id === "actions")
  if (!column?.cell) throw new Error("the claims list has no actions column")
  const render = column.cell as unknown as (context: {
    row: { original: ExpenseClaimDto }
  }) => ReactElement
  return renderToString(render({ row: { original: claim() } }))
}

function mobileCard(): string {
  // The label the list builds for the card: `actionsFor` filled with the
  // claim's described employee name, exactly as `describeClaim` feeds it.
  const actionsTriggerLabel = actionsForEn.replace(
    "{name}",
    formatClaimEmployeeName(EMPLOYEE_ID, resolveEmployee, unknownEn)
  )
  return renderToString(
    <ExpenseClaimMobileCard
      claim={claim()}
      copy={cardCopy}
      actions={[{ id: "view", label: "View", onSelect: () => undefined }]}
      actionsTriggerLabel={actionsTriggerLabel}
    />
  )
}

describe("the employee name a claim row is described by", () => {
  it("names the employee when the directory resolves them", () => {
    resolved = { [EMPLOYEE_ID]: EMPLOYEE_NAME }
    expect(
      formatClaimEmployeeName(EMPLOYEE_ID, resolveEmployee, unknownEn)
    ).toBe(EMPLOYEE_NAME)
  })

  it("falls back to the localized copy, never the id, when unresolved", () => {
    resolved = {}
    const text = formatClaimEmployeeName(
      EMPLOYEE_ID,
      resolveEmployee,
      unknownEn
    )
    expect(text).toBe(unknownEn)
    expect(text).not.toContain(EMPLOYEE_ID)
  })

  it("has a localized fallback in both locales", () => {
    expect(unknownEn).toBeTruthy()
    expect(unknownAr).toBeTruthy()
    expect(unknownAr).not.toBe(unknownEn)
  })
})

describe("the desktop row-action label", () => {
  it("names the resolved employee", () => {
    resolved = { [EMPLOYEE_ID]: EMPLOYEE_NAME }
    const html = desktopActionsCell()
    expect(html).toContain(`Actions for ${EMPLOYEE_NAME}`)
    expect(html).not.toContain(EMPLOYEE_ID)
  })

  it("uses the unknown-employee copy, never the raw id, when unresolved", () => {
    resolved = {}
    const html = desktopActionsCell()
    expect(html).toContain(`Actions for ${unknownEn}`)
    expect(html).not.toContain(EMPLOYEE_ID)
  })
})

describe("the mobile card actions label", () => {
  it("names the resolved employee", () => {
    resolved = { [EMPLOYEE_ID]: EMPLOYEE_NAME }
    const html = mobileCard()
    expect(html).toContain(`Actions for ${EMPLOYEE_NAME}`)
    expect(html).not.toContain(EMPLOYEE_ID)
  })

  it("uses the unknown-employee copy, never the raw id, when unresolved", () => {
    resolved = {}
    const html = mobileCard()
    expect(html).toContain(`Actions for ${unknownEn}`)
    expect(html).not.toContain(EMPLOYEE_ID)
  })
})
