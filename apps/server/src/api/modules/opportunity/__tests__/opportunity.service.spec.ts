import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { OpportunityErrorCode } from "@avuny/contracts/opportunity"
import { fail } from "@avuny/utils"
import type { CrmOpportunity } from "@avuny/db"
import { createOpportunityService } from "../opportunity.service.js"
import {
  createFakeOpportunityRepository,
  makeOpportunityRow,
  FakeActivityLog,
  FakeLeadPort,
  FakeModuleGate,
  FakePartyPort,
  FakePermissionChecker,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"

function setup(
  initial: CrmOpportunity[] = [makeOpportunityRow()],
  leads: { id: string; convertedPartyId: string | null }[] = [
    { id: "lead-1", convertedPartyId: null },
  ]
) {
  const repository = createFakeOpportunityRepository(initial)
  const permissions = new FakePermissionChecker(true)
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate({ crm: "enabled" })
  const leadsPort = new FakeLeadPort(leads)
  const party = new FakePartyPort()
  const service = createOpportunityService({
    repository,
    permissions,
    activityLog,
    modules,
    leads: leadsPort,
    party,
  })
  return {
    service,
    repository,
    permissions,
    activityLog,
    modules,
    leadsPort,
    party,
  }
}

const createInput = {
  leadId: "lead-1",
  ownerId: "owner-1",
  title: "Acme Corp — annual plan",
  amountMinor: "12500",
  currencyCode: "EGP",
  expectedCloseDate: "2026-12-31",
}

describe("opportunity service", () => {
  /* ---------------------------------------------------------- authorization */

  const requiredCalls = [
    [
      "create",
      (t: ReturnType<typeof setup>) =>
        t.service.create(ACTOR, ORG, createInput),
    ],
    [
      "get",
      (t: ReturnType<typeof setup>) =>
        t.service.get(ACTOR, ORG, "opportunity-1"),
    ],
    [
      "list",
      (t: ReturnType<typeof setup>) =>
        t.service.list(ACTOR, ORG, {
          page: 1,
          pageSize: 20,
          search: undefined,
        }),
    ],
    [
      "listOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listOptions(ACTOR, ORG, { limit: 20, search: undefined }),
    ],
    [
      "update",
      (t: ReturnType<typeof setup>) =>
        t.service.update(
          ACTOR,
          ORG,
          "opportunity-1",
          { title: "New" },
          { title: "New" }
        ),
    ],
    [
      "delete",
      (t: ReturnType<typeof setup>) =>
        t.service.delete(ACTOR, ORG, "opportunity-1"),
    ],
    [
      "advance",
      (t: ReturnType<typeof setup>) =>
        t.service.advance(ACTOR, ORG, "opportunity-1", {
          stage: "QUALIFICATION",
        }),
    ],
    [
      "win",
      (t: ReturnType<typeof setup>) =>
        t.service.win(ACTOR, ORG, "opportunity-1"),
    ],
    [
      "lose",
      (t: ReturnType<typeof setup>) =>
        t.service.lose(ACTOR, ORG, "opportunity-1", { reason: "No budget" }),
    ],
    [
      "reopen",
      (t: ReturnType<typeof setup>) =>
        t.service.reopen(ACTOR, ORG, "opportunity-1"),
    ],
    [
      "pipeline",
      (t: ReturnType<typeof setup>) => t.service.pipeline(ACTOR, ORG),
    ],
    [
      "report",
      (t: ReturnType<typeof setup>) => t.service.report(ACTOR, ORG, {}),
    ],
  ] as const

  it("checks the permission for every method, and denies without it", async () => {
    for (const [name, call] of requiredCalls) {
      const t = setup()
      t.permissions.setAllow(false)
      const result = await call(t)
      expect(result.success, name).toBe(false)
      if (!result.success) {
        expect(result.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
      }
    }
  })

  it("checks the right permission key per method (DEAL-AC6, RBAC)", async () => {
    const t = setup()
    await t.service.create(ACTOR, ORG, createInput)
    await t.service.get(ACTOR, ORG, "opportunity-1")
    await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: undefined,
    })
    await t.service.listOptions(ACTOR, ORG, { limit: 20 })
    await t.service.update(
      ACTOR,
      ORG,
      "opportunity-1",
      { title: "x" },
      { title: "x" }
    )
    await t.service.delete(ACTOR, ORG, "opportunity-1")
    await t.service.win(ACTOR, ORG, "opportunity-1")
    await t.service.lose(ACTOR, ORG, "opportunity-1", { reason: "x" })
    const keys = t.permissions.checks.map((c) => c.key)
    expect(keys).toContain("create:opportunity")
    expect(keys).toContain("read:opportunity")
    expect(keys).toContain("list:opportunity")
    expect(keys).toContain("update:opportunity")
    expect(keys).toContain("delete:opportunity")
    expect(keys).toContain("win:opportunity")
    expect(keys).toContain("lose:opportunity")
  })

  /* ---------------------------------------------------------- module gate */

  it("rejects writes while crm is disabled, leaves reads open (DEAL-AC7, DEAL-R7)", async () => {
    const t = setup()
    t.modules.setState("crm", "off")
    const created = await t.service.create(ACTOR, ORG, createInput)
    expect(created.success).toBe(false)
    if (!created.success) {
      expect(created.error).toBe(OpportunityErrorCode.CRM_MODULE_DISABLED)
    }
    const updated = await t.service.update(
      ACTOR,
      ORG,
      "opportunity-1",
      { title: "x" },
      { title: "x" }
    )
    expect(updated.success).toBe(false)
    const won = await t.service.win(ACTOR, ORG, "opportunity-1")
    expect(won.success).toBe(false)
    // Reads are NOT gated.
    expect((await t.service.get(ACTOR, ORG, "opportunity-1")).success).toBe(
      true
    )
    expect(
      (
        await t.service.list(ACTOR, ORG, {
          page: 1,
          pageSize: 20,
          search: undefined,
        })
      ).success
    ).toBe(true)
  })

  /* ---------------------------------------------------------- create */

  it("creates a deal in PROSPECTING with the lead's converted party when converted (DEAL-R2)", async () => {
    const t = setup([], [{ id: "lead-9", convertedPartyId: "party-9" }])
    const result = await t.service.create(ACTOR, ORG, {
      ...createInput,
      leadId: "lead-9",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.stage).toBe("PROSPECTING")
      expect(result.data.partyId).toBe("party-9")
      expect(result.data.amountMinor).toBe("12500")
      expect(result.data.currencyCode).toBe("EGP")
    }
    expect(t.activityLog.entries).toHaveLength(1)
    expect(t.activityLog.entries[0]?.action).toBe("opportunity.created")
  })

  it("rejects create without a lead in this organization (DEAL-AC1, DEAL-R2)", async () => {
    const t = setup([], [])
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe(OpportunityErrorCode.CRM_LEAD_NOT_FOUND)
    }
  })

  it("rejects a negative or fractional amount at the service layer (DEAL-AC5, DEAL-R3)", async () => {
    const t = setup()
    for (const amountMinor of ["-5", "12.5", "1".repeat(16), ""]) {
      const result = await t.service.create(ACTOR, ORG, {
        ...createInput,
        amountMinor,
      })
      expect(result.success, amountMinor).toBe(false)
      if (!result.success) {
        expect(result.error).toBe(OpportunityErrorCode.CRM_AMOUNT_INVALID)
      }
    }
  })

  /* ---------------------------------------------------------- get / list */

  it("returns 404 for a missing or other-org deal (DEAL-AC6, DEAL-R1)", async () => {
    const t = setup()
    const missing = await t.service.get(ACTOR, ORG, "nope")
    expect(missing.success).toBe(false)
    if (!missing.success) {
      expect(missing.error).toBe(OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND)
    }
    const otherOrg = await t.service.get(ACTOR, "org-2", "opportunity-1")
    expect(otherOrg.success).toBe(false)
    const list = await t.service.list(ACTOR, "org-2", {
      page: 1,
      pageSize: 20,
      search: undefined,
    })
    expect(list.success).toBe(true)
    if (list.success) expect(list.data.items).toHaveLength(0)
  })

  it("lists with stage, owner, lead, party and close-date filters", async () => {
    const t = setup([
      makeOpportunityRow({ id: "o1", stage: "NEGOTIATION", amountMinor: 100 }),
      makeOpportunityRow({
        id: "o2",
        stage: "WON",
        leadId: "lead-2",
        partyId: "party-2",
        wonAt: new Date("2026-01-02T00:00:00Z"),
      }),
      makeOpportunityRow({
        id: "o3",
        stage: "PROSPECTING",
        expectedCloseDate: "2026-06-01",
      }),
    ])
    const byStage = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: undefined,
      stage: "WON",
    })
    expect(byStage.success && byStage.data.items.map((i) => i.id)).toEqual([
      "o2",
    ])
    const byLead = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: undefined,
      leadId: "lead-2",
    })
    expect(byLead.success && byLead.data.items.map((i) => i.id)).toEqual(["o2"])
    const byClose = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: undefined,
      closeFrom: "2026-06-01",
      closeTo: "2026-06-01",
    })
    expect(byClose.success && byClose.data.items.map((i) => i.id)).toEqual([
      "o3",
    ])
  })

  it("cursor-paginates options by title", async () => {
    const t = setup([
      makeOpportunityRow({
        id: "11111111-1111-4111-8111-111111111111",
        title: "Beta",
      }),
      makeOpportunityRow({
        id: "22222222-2222-4222-8222-222222222222",
        title: "Alpha",
      }),
    ])
    const page = await t.service.listOptions(ACTOR, ORG, { limit: 1 })
    expect(page.success).toBe(true)
    if (page.success) {
      expect(page.data.items.map((i) => i.name)).toEqual(["Alpha"])
      expect(page.data.nextCursor).toBeTruthy()
      const next = await t.service.listOptions(ACTOR, ORG, {
        limit: 1,
        cursor: page.data.nextCursor ?? undefined,
      })
      expect(next.success && next.data.items.map((i) => i.name)).toEqual([
        "Beta",
      ])
    }
  })

  /* ---------------------------------------------------------- update */

  it("updates title, amount, currency and close date; clears the close date with null", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "opportunity-1",
      {
        title: "New title",
        amountMinor: "9900",
        currencyCode: "USD",
        expectedCloseDate: null,
      },
      {
        title: "New title",
        amountMinor: "9900",
        currencyCode: "USD",
        expectedCloseDate: null,
      }
    )
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.title).toBe("New title")
      expect(result.data.amountMinor).toBe("9900")
      expect(result.data.currencyCode).toBe("USD")
      expect(result.data.expectedCloseDate).toBeNull()
    }
    expect(t.activityLog.entries[0]?.metadata).toEqual({
      changedFields: [
        "title",
        "amountMinor",
        "currencyCode",
        "expectedCloseDate",
      ],
    })
  })

  it("rejects a stage field in the update body with 409 (DEAL-AC4, DEAL-R6)", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "opportunity-1",
      { title: "New" },
      { title: "New", stage: "WON" }
    )
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe(OpportunityErrorCode.CRM_INVALID_TRANSITION)
    }
  })

  it("rejects a leadId change in the update body with 409 (DEAL-AC1, DEAL-R2)", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "opportunity-1",
      { title: "New" },
      { title: "New", leadId: "lead-2" }
    )
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe(OpportunityErrorCode.CRM_INVALID_TRANSITION)
    }
  })

  /* ---------------------------------------------------------- delete */

  it("soft-deletes an open deal and audits it", async () => {
    const t = setup()
    const result = await t.service.delete(ACTOR, ORG, "opportunity-1")
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.id).toBe("opportunity-1")
    expect((await t.service.get(ACTOR, ORG, "opportunity-1")).success).toBe(
      false
    )
    expect(t.activityLog.entries[0]?.action).toBe("opportunity.deleted")
  })

  it("rejects deleting a WON deal (SPEC §8)", async () => {
    const t = setup([makeOpportunityRow({ stage: "WON" })])
    const result = await t.service.delete(ACTOR, ORG, "opportunity-1")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe(OpportunityErrorCode.CRM_INVALID_TRANSITION)
    }
  })

  /* ---------------------------------------------------------- advance */

  it("advances forward and backward between open stages, audited (DEAL-R6)", async () => {
    const t = setup()
    const fwd = await t.service.advance(ACTOR, ORG, "opportunity-1", {
      stage: "QUALIFICATION",
    })
    expect(fwd.success && fwd.data.stage).toBe("QUALIFICATION")
    const back = await t.service.advance(ACTOR, ORG, "opportunity-1", {
      stage: "PROSPECTING",
    })
    expect(back.success && back.data.stage).toBe("PROSPECTING")
    expect(t.activityLog.entries.map((e) => [e.action, e.metadata])).toEqual([
      ["opportunity.advanced", { from: "PROSPECTING", to: "QUALIFICATION" }],
      ["opportunity.advanced", { from: "QUALIFICATION", to: "PROSPECTING" }],
    ])
  })

  it("rejects advancing from a terminal stage or to the same stage", async () => {
    // MoveStageSchema only accepts open stages, so "advance to WON/LOST"
    // is a 422 at the route layer (covered by the integration test); the
    // service-level rule is that nothing may leave a terminal stage and
    // a move to the current stage is not a transition.
    const t = setup([
      makeOpportunityRow(),
      makeOpportunityRow({ id: "won", stage: "WON" }),
      makeOpportunityRow({ id: "lost", stage: "LOST" }),
    ])
    const same = await t.service.advance(ACTOR, ORG, "opportunity-1", {
      stage: "PROSPECTING",
    })
    expect(same).toMatchObject({
      success: false,
      error: OpportunityErrorCode.CRM_INVALID_TRANSITION,
    })
    for (const id of ["won", "lost"]) {
      const result = await t.service.advance(ACTOR, ORG, id, {
        stage: "QUALIFICATION",
      })
      expect(result).toMatchObject({
        success: false,
        error: OpportunityErrorCode.CRM_INVALID_TRANSITION,
      })
    }
    const won = setup([makeOpportunityRow({ stage: "WON" })])
    const fromWon = await won.service.advance(ACTOR, ORG, "opportunity-1", {
      stage: "PROPOSAL",
    })
    expect(fromWon.success).toBe(false)
  })

  /* ---------------------------------------------------------- win */

  async function negotiableSetup(partyId: string | null) {
    const t = setup(
      [makeOpportunityRow({ stage: "NEGOTIATION", partyId })],
      [{ id: "lead-1", convertedPartyId: partyId }]
    )
    return t
  }

  it("wins a NEGOTIATION deal with a converted party and sets won_at (DEAL-AC2, DEAL-R5)", async () => {
    const t = await negotiableSetup("party-1")
    const result = await t.service.win(ACTOR, ORG, "opportunity-1")
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.stage).toBe("WON")
      expect(result.data.wonAt).not.toBeNull()
    }
    expect(t.activityLog.entries[0]).toMatchObject({
      action: "opportunity.won",
      metadata: { from: "NEGOTIATION", to: "WON" },
    })
    expect(t.party.assertCalls).toEqual([{ orgId: ORG, partyId: "party-1" }])
  })

  it("refuses to win without a converted party (DEAL-AC2, DEAL-R5)", async () => {
    const t = await negotiableSetup(null)
    const result = await t.service.win(ACTOR, ORG, "opportunity-1")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe(
        OpportunityErrorCode.CRM_WIN_REQUIRES_CONVERTED_PARTY
      )
    }
    expect(t.party.assertCalls).toHaveLength(0)
  })

  it("refuses to win from any stage but NEGOTIATION, and refuses a second win", async () => {
    const t = setup([
      makeOpportunityRow({ stage: "PROPOSAL", partyId: "party-1" }),
    ])
    const early = await t.service.win(ACTOR, ORG, "opportunity-1")
    expect(early.success).toBe(false)
    const won = await negotiableSetup("party-1")
    expect((await won.service.win(ACTOR, ORG, "opportunity-1")).success).toBe(
      true
    )
    const second = await won.service.win(ACTOR, ORG, "opportunity-1")
    expect(second.success).toBe(false)
    if (!second.success) {
      expect(second.error).toBe(OpportunityErrorCode.CRM_INVALID_TRANSITION)
    }
  })

  it("refuses to win when the linked party is missing or inactive", async () => {
    const t = await negotiableSetup("party-1")
    t.party.assertResult = { ok: false, reason: "party_not_found" }
    const missing = await t.service.win(ACTOR, ORG, "opportunity-1")
    expect(missing.success).toBe(false)
    if (!missing.success) {
      expect(missing.error).toBe(OpportunityErrorCode.CRM_PARTY_NOT_FOUND)
    }
    t.party.assertResult = { ok: false, reason: "party_inactive" }
    const inactive = await t.service.win(ACTOR, ORG, "opportunity-1")
    expect(inactive.success).toBe(false)
    if (!inactive.success) {
      expect(inactive.error).toBe(
        OpportunityErrorCode.CRM_PARTY_ROLE_NOT_ACTIVE
      )
    }
  })

  /* ---------------------------------------------------------- lose / reopen */

  it("loses with a reason, records lost_reason and lost_at; rejects without a reason (DEAL-AC3, DEAL-R5)", async () => {
    const t = await negotiableSetup(null)
    const noReason = await t.service.lose(ACTOR, ORG, "opportunity-1", {
      reason: "   ",
    })
    expect(noReason.success).toBe(false)
    if (!noReason.success) {
      expect(noReason.error).toBe(OpportunityErrorCode.CRM_LOST_REASON_REQUIRED)
    }
    const lost = await t.service.lose(ACTOR, ORG, "opportunity-1", {
      reason: "No budget",
    })
    expect(lost.success).toBe(true)
    if (lost.success) {
      expect(lost.data.stage).toBe("LOST")
      expect(lost.data.lostReason).toBe("No budget")
      expect(lost.data.lostAt).not.toBeNull()
    }
    expect(t.activityLog.entries[0]?.action).toBe("opportunity.lost")
  })

  it("reopens a LOST deal to NEGOTIATION and clears the reason; WON never reopens (DEAL-AC3, DEAL-R5)", async () => {
    const t = setup([
      makeOpportunityRow({
        stage: "LOST",
        lostReason: "No budget",
        lostAt: new Date("2026-01-02T00:00:00Z"),
      }),
    ])
    const reopened = await t.service.reopen(ACTOR, ORG, "opportunity-1")
    expect(reopened.success).toBe(true)
    if (reopened.success) {
      expect(reopened.data.stage).toBe("NEGOTIATION")
      expect(reopened.data.lostReason).toBeNull()
      expect(reopened.data.lostAt).toBeNull()
    }
    const won = setup([makeOpportunityRow({ stage: "WON" })])
    const noReopen = await won.service.reopen(ACTOR, ORG, "opportunity-1")
    expect(noReopen.success).toBe(false)
    if (!noReopen.success) {
      expect(noReopen.error).toBe(OpportunityErrorCode.CRM_INVALID_TRANSITION)
    }
  })

  /* ---------------------------------------------------------- pipeline */

  it("groups pipeline sums by stage and currency, never mixed (DEAL-AC5, DEAL-R3)", async () => {
    const t = setup([
      makeOpportunityRow({
        id: "o1",
        stage: "PROSPECTING",
        amountMinor: 100,
        currencyCode: "EGP",
      }),
      makeOpportunityRow({
        id: "o2",
        stage: "PROSPECTING",
        amountMinor: 50,
        currencyCode: "USD",
      }),
      makeOpportunityRow({
        id: "o3",
        stage: "PROSPECTING",
        amountMinor: 25,
        currencyCode: "EGP",
      }),
      makeOpportunityRow({
        id: "o4",
        stage: "WON",
        amountMinor: 1000,
        currencyCode: "EGP",
      }),
    ])
    const result = await t.service.pipeline(ACTOR, ORG)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.stages.map((s) => s.stage)).toEqual([
        "PROSPECTING",
        "QUALIFICATION",
        "PROPOSAL",
        "NEGOTIATION",
        "WON",
        "LOST",
      ])
      const prospecting = result.data.stages[0]
      expect(prospecting?.count).toBe(3)
      expect(prospecting?.totals).toEqual([
        { currencyCode: "EGP", amountMinor: "125" },
        { currencyCode: "USD", amountMinor: "50" },
      ])
      // Board order within a stage is newest first (same createdAt here,
      // so id desc — the Drizzle repository orders createdAt desc, id desc).
      expect(result.data.items.map((i) => i.id)).toEqual([
        "o3",
        "o2",
        "o1",
        "o4",
      ])
    }
  })

  /* ---------------------------------------------------------- linkConvertedParty */

  it("sets party_id on open deals of a converting lead (SPEC §2.3)", async () => {
    const t = setup([
      makeOpportunityRow({ id: "o1", leadId: "lead-1", partyId: null }),
      makeOpportunityRow({ id: "o2", leadId: "lead-1", partyId: "party-old" }),
      makeOpportunityRow({ id: "o3", leadId: "lead-2", partyId: null }),
    ])
    await t.service.linkConvertedParty(ORG, "lead-1", "party-9")
    expect(t.repository.rows.get("o1")?.partyId).toBe("party-9")
    expect(t.repository.rows.get("o2")?.partyId).toBe("party-old")
    expect(t.repository.rows.get("o3")?.partyId).toBeNull()
  })

  it("never exposes personal data in audit metadata (DEAL-AC9, DEAL-R8)", async () => {
    const t = setup()
    await t.service.create(ACTOR, ORG, createInput)
    await t.service.advance(ACTOR, ORG, "opportunity-1", {
      stage: "QUALIFICATION",
    })
    const serialized = JSON.stringify(t.activityLog.entries)
    expect(serialized).not.toContain("Acme")
    expect(serialized).not.toContain("Ada")
  })

  /* ---------------------------------------------------------- report (DEAL-P4-01) */

  const REPORT_NOW = new Date("2026-06-01T12:00:00Z")

  it("returns zeros and a null rate with no deals (DEAL-P4-01)", async () => {
    const t = setup([])
    const result = await t.service.report(ACTOR, ORG, {}, REPORT_NOW)
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.winRate).toEqual({
      won: 0,
      lost: 0,
      rate: null,
      byOwner: [],
    })
    expect(result.data.averageDealSize).toEqual([])
    expect(result.data.aging.byAge).toEqual([
      { bucket: "0-7", count: 0 },
      { bucket: "8-30", count: 0 },
      { bucket: "31-90", count: 0 },
      { bucket: "90+", count: 0 },
    ])
    expect(result.data.aging.byStageAge).toEqual(result.data.aging.byAge)
  })

  it("computes win rate overall and by owner, and average size per currency (DEAL-P4-01)", async () => {
    const t = setup([
      makeOpportunityRow({
        id: "o1",
        ownerId: "owner-1",
        stage: "WON",
        amountMinor: 1000,
        currencyCode: "USD",
        wonAt: new Date("2026-05-10T10:00:00Z"),
      }),
      makeOpportunityRow({
        id: "o2",
        ownerId: "owner-1",
        stage: "WON",
        amountMinor: 3000,
        currencyCode: "USD",
        wonAt: new Date("2026-05-12T10:00:00Z"),
      }),
      makeOpportunityRow({
        id: "o3",
        ownerId: "owner-1",
        stage: "LOST",
        amountMinor: 700,
        currencyCode: "USD",
        lostAt: new Date("2026-05-11T10:00:00Z"),
      }),
      makeOpportunityRow({
        id: "o4",
        ownerId: "owner-2",
        stage: "WON",
        amountMinor: 500,
        currencyCode: "EUR",
        wonAt: new Date("2026-05-09T10:00:00Z"),
      }),
    ])
    const result = await t.service.report(ACTOR, ORG, {}, REPORT_NOW)
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.winRate).toEqual({
      won: 3,
      lost: 1,
      rate: 0.75,
      byOwner: [
        { ownerId: "owner-1", won: 2, lost: 1, rate: 0.6667 },
        { ownerId: "owner-2", won: 1, lost: 0, rate: 1 },
      ],
    })
    expect(result.data.averageDealSize).toEqual([
      { currencyCode: "EUR", averageAmountMinor: "500", count: 1 },
      { currencyCode: "USD", averageAmountMinor: "2000", count: 2 },
    ])
  })

  it("restricts win rate and average size to the from/to period (DEAL-P4-01)", async () => {
    const t = setup([
      makeOpportunityRow({
        id: "o1",
        stage: "WON",
        amountMinor: 1000,
        currencyCode: "USD",
        wonAt: new Date("2026-01-05T10:00:00Z"),
      }),
      makeOpportunityRow({
        id: "o2",
        stage: "WON",
        amountMinor: 4000,
        currencyCode: "USD",
        wonAt: new Date("2026-05-20T10:00:00Z"),
      }),
      makeOpportunityRow({
        id: "o3",
        stage: "LOST",
        amountMinor: 100,
        currencyCode: "USD",
        lostAt: new Date("2026-05-21T10:00:00Z"),
      }),
    ])
    const result = await t.service.report(
      ACTOR,
      ORG,
      { from: "2026-05-01", to: "2026-05-31" },
      REPORT_NOW
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.winRate.won).toBe(1)
    expect(result.data.winRate.lost).toBe(1)
    expect(result.data.winRate.rate).toBe(0.5)
    expect(result.data.averageDealSize).toEqual([
      { currencyCode: "USD", averageAmountMinor: "4000", count: 1 },
    ])
  })

  it("buckets open deals by age (DEAL-P4-01)", async () => {
    const daysAgo = (days: number) =>
      new Date(REPORT_NOW.getTime() - days * 86_400_000)
    const t = setup([
      makeOpportunityRow({ id: "o1", createdAt: daysAgo(2) }),
      makeOpportunityRow({ id: "o2", createdAt: daysAgo(10) }),
      makeOpportunityRow({ id: "o3", createdAt: daysAgo(40) }),
      makeOpportunityRow({ id: "o4", createdAt: daysAgo(100) }),
      makeOpportunityRow({
        id: "o5",
        stage: "WON",
        createdAt: daysAgo(200),
        wonAt: daysAgo(5),
      }),
    ])
    const result = await t.service.report(ACTOR, ORG, {}, REPORT_NOW)
    expect(result.success).toBe(true)
    if (!result.success) return
    // Closed deals are not aged; the fake repo derives stage entry from
    // creation, so both series agree here (the audit-derived stage clock
    // is covered by the integration test).
    expect(result.data.aging.byAge).toEqual([
      { bucket: "0-7", count: 1 },
      { bucket: "8-30", count: 1 },
      { bucket: "31-90", count: 1 },
      { bucket: "90+", count: 1 },
    ])
    expect(result.data.aging.byStageAge).toEqual(result.data.aging.byAge)
  })

  it("scopes the report to one owner when ownerId is given (DEAL-P4-01)", async () => {
    const t = setup([
      makeOpportunityRow({
        id: "o1",
        ownerId: "owner-1",
        stage: "WON",
        amountMinor: 1000,
        currencyCode: "USD",
        wonAt: new Date("2026-05-10T10:00:00Z"),
      }),
      makeOpportunityRow({
        id: "o2",
        ownerId: "owner-2",
        stage: "WON",
        amountMinor: 9000,
        currencyCode: "USD",
        wonAt: new Date("2026-05-10T10:00:00Z"),
      }),
    ])
    const result = await t.service.report(
      ACTOR,
      ORG,
      { ownerId: "owner-1" },
      REPORT_NOW
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.winRate.won).toBe(1)
    expect(result.data.averageDealSize).toEqual([
      { currencyCode: "USD", averageAmountMinor: "1000", count: 1 },
    ])
  })
})
