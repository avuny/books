import { describe, expect, it } from "vitest"

import { formatDateOnly } from "../lib/format-date.js"
import { formatMinorAmount } from "../lib/money.js"
import type { OpportunityListItemDto } from "../types.js"
import {
  mapOpportunityListItemToRow,
  type OpportunityListRowDeps,
} from "./opportunity-columns.js"

const ITEM: OpportunityListItemDto = {
  id: "opp-1",
  orgId: "org-1",
  leadId: "lead-1",
  partyId: null,
  ownerId: "user-1",
  title: "Acme Corp — annual plan",
  amountMinor: "12550",
  currencyCode: "EGP",
  stage: "NEGOTIATION",
  expectedCloseDate: "2026-12-15",
  wonAt: null,
  lostAt: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-02T10:00:00.000Z",
  deletedAt: null,
}

const DEPS: OpportunityListRowDeps = {
  getLeadName: (leadId) => (leadId === "lead-1" ? "Acme Corp" : null),
  getOwnerName: (ownerId) => (ownerId === "user-1" ? "Sara" : null),
  formatAmount: (item) =>
    formatMinorAmount(item.amountMinor, item.currencyCode, "en"),
  formatDate: (iso) =>
    new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
      new Date(iso)
    ),
  formatDateOnly: (iso) => formatDateOnly(iso, "en"),
  unknownLead: "Unknown lead",
  unknownOwner: "Unknown owner",
}

describe("mapOpportunityListItemToRow", () => {
  it("resolves names and formats amount and dates", () => {
    const row = mapOpportunityListItemToRow(ITEM, DEPS)
    expect(row).toEqual({
      id: "opp-1",
      title: "Acme Corp — annual plan",
      leadName: "Acme Corp",
      amountLabel: "125.50 EGP",
      stage: "NEGOTIATION",
      expectedCloseDateLabel: "Dec 15, 2026",
      ownerName: "Sara",
      createdLabel: "Nov 1, 2026",
    })
  })

  it("falls back to the unknown labels when names do not resolve", () => {
    const row = mapOpportunityListItemToRow(
      { ...ITEM, leadId: "lead-missing", ownerId: "user-missing" },
      DEPS
    )
    expect(row.leadName).toBe("Unknown lead")
    expect(row.ownerName).toBe("Unknown owner")
  })

  it("shows an em dash when there is no expected close date", () => {
    const row = mapOpportunityListItemToRow(
      { ...ITEM, expectedCloseDate: null },
      DEPS
    )
    expect(row.expectedCloseDateLabel).toBe("—")
  })
})
