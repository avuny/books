import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactElement } from "react"

import { resources } from "../../../i18n/resources"
import type { ExpenseClaimDto } from "../types"
import { APPROVER_PLACEHOLDER, formatApproverName } from "../lib/approver-name"
import { createExpenseClaimColumns } from "./expense-claim-columns"
import {
  ExpenseClaimMobileCard,
  type ExpenseClaimMobileCardCopy,
} from "./expense-claim-mobile-card"

// #1607: the claims list renders the approver's display name, a readable
// localized fallback when it cannot be resolved, and the empty placeholder
// before a decision — never the raw `decidedBy` user id.

const APPROVER_USER_ID = "9d1b6f0e-3a4c-4c62-9b9a-5f0d7c2a1b30"
const APPROVER_NAME = "sara"

const notShownEn = resources.en.expenses.table.approverNameNotShown
const notShownAr = resources.ar.expenses.table.approverNameNotShown

function claim(decidedBy: string | null): ExpenseClaimDto {
  return {
    id: "0f8f3a52-5b1e-4b1e-9d33-2f6f0c9a7a11",
    orgId: "5b3c1d2e-6a7f-4c8b-9d0e-1f2a3b4c5d6e",
    employeeId: "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
    currency: "USD",
    totalAmountMinor: "12550",
    status: decidedBy ? "APPROVED" : "SUBMITTED",
    lines: [],
    note: null,
    requestedBy: "c2b3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
    decidedBy,
    decidedAt: decidedBy ? "2026-12-15T13:00:00.000Z" : null,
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
  actionsFor: (name: string) => `Actions for ${name}`,
  getClaimStatusLabel: () => "Approved",
  formatDate: () => "15 Dec 2026",
  formatMoney: (amountMinor: string, currency: string) =>
    `${amountMinor} ${currency}`,
  getEmployeeName: () => "Mona",
  unknownEmployee: "Unknown employee",
  formatApprover: (decidedBy: string | null) =>
    formatApproverName(decidedBy, resolveApprover, notShownEn),
}

let resolved: Record<string, string> = { [APPROVER_USER_ID]: APPROVER_NAME }
const resolveApprover = (userId: string) => resolved[userId] ?? null

const cardCopy: ExpenseClaimMobileCardCopy = {
  totalLabel: columnsCopy.total,
  linesLabel: columnsCopy.lines,
  decidedByLabel: columnsCopy.decidedBy,
  createdLabel: columnsCopy.created,
  getClaimStatusLabel: columnsCopy.getClaimStatusLabel,
  formatDate: columnsCopy.formatDate,
  formatMoney: columnsCopy.formatMoney,
  getEmployeeName: columnsCopy.getEmployeeName,
  unknownEmployee: columnsCopy.unknownEmployee,
  formatApprover: columnsCopy.formatApprover,
}

function desktopCell(decidedBy: string | null): string {
  const column = createExpenseClaimColumns({
    copy: columnsCopy,
    getActions: () => [],
  }).find(
    (candidate) =>
      "accessorKey" in candidate && candidate.accessorKey === "decidedBy"
  )
  if (!column?.cell) throw new Error("the claims list has no decided-by cell")
  const render = column.cell as unknown as (context: {
    row: { original: ExpenseClaimDto }
  }) => ReactElement
  return renderToString(render({ row: { original: claim(decidedBy) } }))
}

function mobileCard(decidedBy: string | null): string {
  return renderToString(
    <ExpenseClaimMobileCard
      claim={claim(decidedBy)}
      copy={cardCopy}
      actions={[]}
      actionsTriggerLabel="Actions for Mona"
    />
  )
}

describe("the decided-by text on a claim row", () => {
  it("names the approver when the member directory resolves them", () => {
    resolved = { [APPROVER_USER_ID]: APPROVER_NAME }
    expect(
      formatApproverName(APPROVER_USER_ID, resolveApprover, notShownEn)
    ).toBe(APPROVER_NAME)
  })

  it("falls back to readable copy, never the user id, when the name is unresolved", () => {
    resolved = {}
    const text = formatApproverName(
      APPROVER_USER_ID,
      resolveApprover,
      notShownEn
    )
    expect(text).toBe(notShownEn)
    expect(text).not.toContain(APPROVER_USER_ID)
  })

  it("keeps the empty placeholder before a decision", () => {
    expect(formatApproverName(null, resolveApprover, notShownEn)).toBe(
      APPROVER_PLACEHOLDER
    )
  })

  it("has a localized fallback in both locales", () => {
    expect(notShownEn).toBeTruthy()
    expect(notShownAr).toBeTruthy()
    expect(notShownAr).not.toBe(notShownEn)
  })
})

describe("the claim list and mobile card", () => {
  it("render the approver's name in the desktop cell", () => {
    resolved = { [APPROVER_USER_ID]: APPROVER_NAME }
    const html = desktopCell(APPROVER_USER_ID)
    expect(html).toContain(APPROVER_NAME)
    expect(html).not.toContain(APPROVER_USER_ID)
  })

  it("render the fallback in the desktop cell when the name is unresolved", () => {
    resolved = {}
    const html = desktopCell(APPROVER_USER_ID)
    expect(html).toContain(notShownEn)
    expect(html).not.toContain(APPROVER_USER_ID)
  })

  it("render the placeholder in the desktop cell before a decision", () => {
    resolved = {}
    expect(desktopCell(null)).toContain(APPROVER_PLACEHOLDER)
  })

  it("render the approver's name in the mobile card", () => {
    resolved = { [APPROVER_USER_ID]: APPROVER_NAME }
    const html = mobileCard(APPROVER_USER_ID)
    expect(html).toContain(APPROVER_NAME)
    expect(html).not.toContain(APPROVER_USER_ID)
  })

  it("render the fallback in the mobile card when the name is unresolved", () => {
    resolved = {}
    const html = mobileCard(APPROVER_USER_ID)
    expect(html).toContain(notShownEn)
    expect(html).not.toContain(APPROVER_USER_ID)
  })

  it("render the placeholder in the mobile card before a decision", () => {
    resolved = {}
    expect(mobileCard(null)).toContain(APPROVER_PLACEHOLDER)
  })
})
