import { describe, expect, it } from "vitest"

import type { OpportunityListItemDto, PipelineStageSummary } from "../types.js"
import { buildPipelineColumns, resolveDropTarget } from "./pipeline-columns.js"

const STAGES: PipelineStageSummary[] = [
  {
    stage: "PROSPECTING",
    count: 2,
    totals: [{ currencyCode: "USD", amountMinor: "150000" }],
  },
  {
    stage: "QUALIFICATION",
    count: 1,
    totals: [
      { currencyCode: "USD", amountMinor: "50000" },
      { currencyCode: "EUR", amountMinor: "25000" },
    ],
  },
  { stage: "NEGOTIATION", count: 1, totals: [] },
  // PROPOSAL, WON and LOST have no summary: they render as empty columns.
]

function item(
  id: string,
  stage: OpportunityListItemDto["stage"],
  amountMinor = "1000"
): OpportunityListItemDto {
  return {
    id,
    orgId: "org-1",
    leadId: "lead-1",
    partyId: null,
    ownerId: "user-1",
    title: `Deal ${id}`,
    amountMinor,
    currencyCode: "USD",
    stage,
    expectedCloseDate: null,
    wonAt: null,
    lostAt: null,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-02T10:00:00.000Z",
    deletedAt: null,
  }
}

const ITEMS = [
  item("opp-1", "PROSPECTING"),
  item("opp-2", "PROSPECTING", "50000"),
  item("opp-3", "QUALIFICATION"),
  item("opp-4", "NEGOTIATION"),
]

describe("buildPipelineColumns", () => {
  const columns = buildPipelineColumns({
    stages: STAGES,
    items: ITEMS,
    getStageLabel: (stage) => `label:${stage}`,
    formatTotal: (totals) =>
      totals.map((t) => `${t.amountMinor} ${t.currencyCode}`).join(" · "),
    buildCardProps: (deal) => ({
      opportunity: deal,
      leadName: "Acme",
      ownerName: "Sara",
      amountLabel: `${deal.amountMinor} USD`,
      expectedCloseDateLabel: "",
      draggable: true,
      onClick: () => {},
    }),
  })

  it("renders one column per stage in OPPORTUNITY_STAGES order", () => {
    expect(columns.map((c) => c.stage)).toEqual([
      "PROSPECTING",
      "QUALIFICATION",
      "PROPOSAL",
      "NEGOTIATION",
      "WON",
      "LOST",
    ])
  })

  it("takes counts and per-currency totals from the server summaries", () => {
    const prospecting = columns[0]!
    expect(prospecting.count).toBe(2)
    expect(prospecting.totalLabel).toBe("150000 USD")
    const qualification = columns[1]!
    expect(qualification.count).toBe(1)
    // Two currencies are never mixed into one sum: both are shown.
    expect(qualification.totalLabel).toBe("50000 USD · 25000 EUR")
  })

  it("groups each card into its own stage column", () => {
    expect(columns[0]!.cards.map((c) => c.opportunity.id)).toEqual([
      "opp-1",
      "opp-2",
    ])
    expect(columns[1]!.cards.map((c) => c.opportunity.id)).toEqual(["opp-3"])
    expect(columns[3]!.cards.map((c) => c.opportunity.id)).toEqual(["opp-4"])
  })

  it("renders stages without a summary as empty columns", () => {
    const proposal = columns[2]!
    expect(proposal.count).toBe(0)
    expect(proposal.totalLabel).toBe("")
    expect(proposal.cards).toEqual([])
    expect(columns[4]!.count).toBe(0)
    expect(columns[5]!.cards).toEqual([])
  })
})

describe("resolveDropTarget", () => {
  it("returns the pending move for a permitted drop to another stage", () => {
    expect(
      resolveDropTarget({
        canUpdate: true,
        items: ITEMS,
        opportunityId: "opp-1",
        targetStage: "QUALIFICATION",
      })
    ).toEqual({ opportunity: ITEMS[0], targetStage: "QUALIFICATION" })
  })

  it("returns null without update permission", () => {
    expect(
      resolveDropTarget({
        canUpdate: false,
        items: ITEMS,
        opportunityId: "opp-1",
        targetStage: "QUALIFICATION",
      })
    ).toBeNull()
  })

  it("returns null for an unknown deal or a drop onto the same stage", () => {
    expect(
      resolveDropTarget({
        canUpdate: true,
        items: ITEMS,
        opportunityId: "missing",
        targetStage: "QUALIFICATION",
      })
    ).toBeNull()
    expect(
      resolveDropTarget({
        canUpdate: true,
        items: ITEMS,
        opportunityId: "opp-1",
        targetStage: "PROSPECTING",
      })
    ).toBeNull()
  })
})
