import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, asc, eq } from "drizzle-orm"
import {
  crmOpportunities,
  organizationActivityLogs,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
} from "@avuny/db"
import { OPPORTUNITY_AUDIT_EVENTS } from "@avuny/contracts/opportunity"
import {
  parsePermissionKey,
  RoleErrorCode,
  type PermissionKey,
} from "@avuny/contracts"
import type {
  OpportunityDto,
  OpportunityOffsetListResponse,
  PipelineReportResponse,
  PipelineResponse,
} from "@avuny/contracts/opportunity"
import { OpportunityErrorCode } from "@avuny/contracts/opportunity"
import { LeadErrorCode } from "@avuny/contracts/lead"
import type { OptionListResponse } from "@avuny/contracts"
import type { SalesOrderOffsetListResponse } from "@avuny/contracts/sales-order"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  disableCrm,
  disableSales,
  enableCrm,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

describe("opportunity routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  /** Fresh tenant with the `crm` module enabled (fresh orgs have it locked). */
  async function createCrmTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableCrm(org.id)
    return { owner, org }
  }

  function opportunityBase(orgId: string): string {
    return `/opportunity/organizations/${orgId}/crm/opportunities`
  }

  function leadBase(orgId: string): string {
    return `/lead/organizations/${orgId}/crm/leads`
  }

  async function createLead(
    owner: TestUser,
    org: TestOrganization
  ): Promise<{ id: string }> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<{ id: string }>(leadBase(org.id), {
        json: {
          ownerId: owner.id,
          contactName: `Lead ${id}`,
          email: `lead-${id}@example.com`,
          phone: "+44 20 7946 0958",
          source: "REFERRAL",
        },
      }),
      201
    )
  }

  async function createOpportunity(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<OpportunityDto> {
    const lead = await createLead(owner, org)
    const id = uniqueId()
    return expectOk(
      await owner.api.post<OpportunityDto>(opportunityBase(org.id), {
        json: {
          leadId: lead.id,
          title: `Deal ${id}`,
          amountMinor: "1000",
          currencyCode: "USD",
          ownerId: owner.id,
          ...overrides,
        },
      }),
      201
    )
  }

  async function advanceToNegotiation(
    owner: TestUser,
    org: TestOrganization,
    opportunityId: string
  ): Promise<void> {
    const base = opportunityBase(org.id)
    for (const stage of ["QUALIFICATION", "PROPOSAL", "NEGOTIATION"]) {
      await expectOk(
        await owner.api.post<OpportunityDto>(
          `${base}/${opportunityId}/advance`,
          {
            json: { stage },
          }
        ),
        200
      )
    }
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every opportunity route without a token", async () => {
      const base = opportunityBase(ZERO_ORG)
      const opportunityId = randomUUID()
      expectFailure(await t.anonymous.get(base), 401)
      expectFailure(await t.anonymous.get(`${base}/options`), 401)
      expectFailure(await t.anonymous.post(base, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${base}/${opportunityId}`), 401)
      expectFailure(
        await t.anonymous.patch(`${base}/${opportunityId}`, { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.post(`${base}/${opportunityId}/advance`, {
          json: { stage: "QUALIFICATION" },
        }),
        401
      )
      expectFailure(await t.anonymous.post(`${base}/${opportunityId}/win`), 401)
      expectFailure(
        await t.anonymous.post(`${base}/${opportunityId}/lose`, {
          json: { reason: "x" },
        }),
        401
      )
      expectFailure(
        await t.anonymous.post(`${base}/${opportunityId}/reopen`),
        401
      )
      expectFailure(
        await t.anonymous.get(
          `/opportunity/organizations/${ZERO_ORG}/crm/pipeline`
        ),
        401
      )
      expectFailure(
        await t.anonymous.get(
          `/opportunity/organizations/${ZERO_ORG}/crm/pipeline/report`
        ),
        401
      )
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createCrmTenant()
      const outsider = await createUser(t.app)
      const deal = await createOpportunity(owner, org)
      const base = opportunityBase(org.id)

      // Reads: 403 (the permission check runs before any data is touched).
      expectFailure(await outsider.api.get(base), 403)
      expectFailure(await outsider.api.get(`${base}/options`), 403)
      expectFailure(await outsider.api.get(`${base}/${deal.id}`), 403)
      expectFailure(
        await outsider.api.get(
          `/opportunity/organizations/${org.id}/crm/pipeline`
        ),
        403
      )
      expectFailure(
        await outsider.api.get(
          `/opportunity/organizations/${org.id}/crm/pipeline/report`
        ),
        403
      )

      // Writes: 403, including lifecycle transitions. (Bodies are
      // schema-valid: route validation runs before the permission check,
      // so a malformed body would 422 instead of reaching the service.)
      const lead = await createLead(owner, org)
      expectFailure(
        await outsider.api.post(base, {
          json: {
            leadId: lead.id,
            title: "Nope",
            ownerId: outsider.id,
            currencyCode: "USD",
          },
        }),
        403
      )
      expectFailure(
        await outsider.api.patch(`${base}/${deal.id}`, {
          json: { title: "Nope" },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${base}/${deal.id}/advance`, {
          json: { stage: "QUALIFICATION" },
        }),
        403
      )
      expectFailure(await outsider.api.post(`${base}/${deal.id}/win`), 403)
      expectFailure(
        await outsider.api.post(`${base}/${deal.id}/lose`, {
          json: { reason: "x" },
        }),
        403
      )
      expectFailure(await outsider.api.post(`${base}/${deal.id}/reopen`), 403)
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while crm is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes crm, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createCrmTenant()
      await disableCrm(org.id)
      const base = opportunityBase(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: {
            leadId: randomUUID(),
            title: "Locked Out",
            ownerId: owner.id,
            currencyCode: "USD",
          },
        }),
        403,
        OpportunityErrorCode.CRM_MODULE_DISABLED
      )

      // Reads are NOT gated: data stays readable while disabled.
      const list = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(0)
      const pipeline = expectOk(
        await owner.api.get<PipelineResponse>(
          `/opportunity/organizations/${org.id}/crm/pipeline`
        ),
        200
      )
      expect(pipeline.stages).toHaveLength(6)
    })
  })

  /* ------------------------------------------------------------------ Lifecycle */
  describe("lifecycle", () => {
    it("creates, reads, lists, options, updates, then still reads (no DELETE route in v1)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const id = uniqueId()

      const lead = await createLead(owner, org)
      const created = expectOk(
        await owner.api.post<OpportunityDto>(base, {
          json: {
            leadId: lead.id,
            title: `Big Deal ${id}`,
            amountMinor: "250000",
            currencyCode: "EUR",
            ownerId: owner.id,
            expectedCloseDate: "2027-06-30",
          },
        }),
        201
      )
      expect(created).toMatchObject({
        orgId: org.id,
        leadId: lead.id,
        stage: "PROSPECTING",
        title: `Big Deal ${id}`,
        amountMinor: "250000",
        currencyCode: "EUR",
        partyId: null,
        wonAt: null,
        lostAt: null,
      })

      const fetched = expectOk(
        await owner.api.get<OpportunityDto>(`${base}/${created.id}`),
        200
      )
      expect(fetched.id).toBe(created.id)

      const list = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.items.map((d) => d.id)).toContain(created.id)

      const options = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 10 },
        }),
        200
      )
      expect(options.items.map((o) => o.id)).toContain(created.id)
      expect(options.items.find((o) => o.id === created.id)?.name).toBe(
        `Big Deal ${id}`
      )

      const updated = expectOk(
        await owner.api.patch<OpportunityDto>(`${base}/${created.id}`, {
          json: { title: `Bigger Deal ${id}`, amountMinor: "300000" },
        }),
        200
      )
      expect(updated.title).toBe(`Bigger Deal ${id}`)
      expect(updated.amountMinor).toBe("300000")
      expect(updated.stage).toBe("PROSPECTING")

      // v1 has no DELETE /crm/opportunities/{id} route (SPEC §6.4 omits
      // it); the service delete is unit-tested only. The deal is still
      // readable after the update.
      const reread = expectOk(
        await owner.api.get<OpportunityDto>(`${base}/${created.id}`),
        200
      )
      expect(reread.title).toBe(`Bigger Deal ${id}`)
    })

    it("advances forward and backward through open stages, never into a terminal stage", async () => {
      const { owner, org } = await createCrmTenant()
      const deal = await createOpportunity(owner, org)
      const base = opportunityBase(org.id)

      for (const stage of ["QUALIFICATION", "PROPOSAL", "NEGOTIATION"]) {
        const moved = expectOk(
          await owner.api.post<OpportunityDto>(`${base}/${deal.id}/advance`, {
            json: { stage },
          }),
          200
        )
        expect(moved.stage).toBe(stage)
      }

      // Backward is allowed between open stages.
      const back = expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/advance`, {
          json: { stage: "PROPOSAL" },
        }),
        200
      )
      expect(back.stage).toBe("PROPOSAL")

      // Same stage is an invalid transition.
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/advance`, {
          json: { stage: "PROPOSAL" },
        }),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )
      // Terminal stages are not in the advance schema at all: 422.
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/advance`, {
          json: { stage: "WON" },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })

    it("refuses to win from an open stage that is not NEGOTIATION", async () => {
      const { owner, org } = await createCrmTenant()
      const deal = await createOpportunity(owner, org)
      await expectFailure(
        await owner.api.post(`${opportunityBase(org.id)}/${deal.id}/win`),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("refuses to win without a converted party, then wins after lead conversion — and creates no Sales document", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const id = uniqueId()

      const lead = await createLead(owner, org)
      const deal = expectOk(
        await owner.api.post<OpportunityDto>(base, {
          json: {
            leadId: lead.id,
            title: `Win Me ${id}`,
            amountMinor: "5000",
            currencyCode: "USD",
            ownerId: owner.id,
          },
        }),
        201
      )
      await advanceToNegotiation(owner, org, deal.id)

      // No party yet: the lead is not converted.
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/win`),
        409,
        OpportunityErrorCode.CRM_WIN_REQUIRES_CONVERTED_PARTY
      )

      // Convert the lead: the deal inherits the new CUSTOMER party.
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/qualify`),
        200
      )
      const converted = expectOk(
        await owner.api.post<{ id: string; convertedPartyId: string }>(
          `${leadBase(org.id)}/${lead.id}/convert`
        ),
        200
      )
      expect(converted.convertedPartyId).not.toBeNull()

      const linked = expectOk(
        await owner.api.get<OpportunityDto>(`${base}/${deal.id}`),
        200
      )
      expect(linked.partyId).toBe(converted.convertedPartyId)

      const won = expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/win`),
        200
      )
      expect(won.stage).toBe("WON")
      expect(won.wonAt).not.toBeNull()
      expect(won.partyId).toBe(converted.convertedPartyId)

      // A second win is an invalid transition (WON is terminal).
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/win`),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )

      // Win creates NO Sales document (SPEC §6.5).
      const orders = expectOk(
        await owner.api.get<SalesOrderOffsetListResponse>(
          `/salesOrder/organizations/${org.id}/sales-orders`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(orders.total).toBe(0)
    })

    it("loses with a reason and reopens to NEGOTIATION; WON never reopens", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)

      // Lose from PROSPECTING is an invalid transition.
      const early = await createOpportunity(owner, org)
      await expectFailure(
        await owner.api.post(`${base}/${early.id}/lose`, {
          json: { reason: "Too early" },
        }),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )

      const deal = await createOpportunity(owner, org)
      await advanceToNegotiation(owner, org, deal.id)

      const lost = expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/lose`, {
          json: { reason: "Chose a competitor" },
        }),
        200
      )
      expect(lost.stage).toBe("LOST")
      expect(lost.lostReason).toBe("Chose a competitor")
      expect(lost.lostAt).not.toBeNull()

      // A second lose is an invalid transition.
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/lose`, {
          json: { reason: "Again" },
        }),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )

      const reopened = expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/reopen`),
        200
      )
      expect(reopened.stage).toBe("NEGOTIATION")
      expect(reopened.lostReason).toBeNull()
      expect(reopened.lostAt).toBeNull()

      // Reopen only works from LOST.
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/reopen`),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("refuses to delete a lead that has deals (SPEC §5.3)", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org)
      await expectOk(
        await owner.api.post<OpportunityDto>(opportunityBase(org.id), {
          json: {
            leadId: lead.id,
            title: `Blocker ${uniqueId()}`,
            ownerId: owner.id,
            currencyCode: "USD",
          },
        }),
        201
      )
      await expectFailure(
        await owner.api.delete(`${leadBase(org.id)}/${lead.id}`),
        409,
        LeadErrorCode.CRM_INVALID_TRANSITION
      )
    })
  })

  /* ------------------------------------------------------------------ Pipeline */
  describe("pipeline", () => {
    it("groups sums by stage and currency and returns all deals in stage order", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const id = uniqueId()

      const first = await createOpportunity(owner, org, {
        title: `Pipe A ${id}`,
        amountMinor: "1000",
        currencyCode: "USD",
      })
      const second = await createOpportunity(owner, org, {
        title: `Pipe B ${id}`,
        amountMinor: "500",
        currencyCode: "USD",
      })
      const third = await createOpportunity(owner, org, {
        title: `Pipe C ${id}`,
        amountMinor: "200",
        currencyCode: "EUR",
      })
      await expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${third.id}/advance`, {
          json: { stage: "QUALIFICATION" },
        }),
        200
      )

      const board = expectOk(
        await owner.api.get<PipelineResponse>(
          `/opportunity/organizations/${org.id}/crm/pipeline`
        ),
        200
      )
      expect(board.stages.map((s) => s.stage)).toEqual([
        "PROSPECTING",
        "QUALIFICATION",
        "PROPOSAL",
        "NEGOTIATION",
        "WON",
        "LOST",
      ])

      const prospecting = board.stages[0]
      expect(prospecting?.count).toBe(2)
      expect(prospecting?.totals).toEqual([
        { currencyCode: "USD", amountMinor: "1500" },
      ])
      const qualification = board.stages[1]
      expect(qualification?.count).toBe(1)
      expect(qualification?.totals).toEqual([
        { currencyCode: "EUR", amountMinor: "200" },
      ])
      expect(board.stages.slice(2).every((s) => s.count === 0)).toBe(true)

      // Items are in stage order, newest first within a stage.
      expect(board.items.map((d) => d.id)).toEqual([
        second.id,
        first.id,
        third.id,
      ])
    })
  })

  /* ------------------------------------------------------------------ Reporting (DEAL-P4-01) */
  describe("reporting", () => {
    /** Full win flow for one deal: advance, qualify + convert its lead, win. */
    async function winDeal(
      owner: TestUser,
      org: TestOrganization,
      overrides: Record<string, unknown> = {}
    ): Promise<OpportunityDto> {
      const base = opportunityBase(org.id)
      const lead = await createLead(owner, org)
      const deal = expectOk(
        await owner.api.post<OpportunityDto>(base, {
          json: {
            leadId: lead.id,
            title: `Win ${uniqueId()}`,
            amountMinor: "1000",
            currencyCode: "USD",
            ownerId: owner.id,
            ...overrides,
          },
        }),
        201
      )
      await advanceToNegotiation(owner, org, deal.id)
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/qualify`),
        200
      )
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/convert`),
        200
      )
      return expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/win`),
        200
      )
    }

    async function loseDeal(
      owner: TestUser,
      org: TestOrganization
    ): Promise<OpportunityDto> {
      const base = opportunityBase(org.id)
      const deal = await createOpportunity(owner, org)
      await advanceToNegotiation(owner, org, deal.id)
      return expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/lose`, {
          json: { reason: "No budget" },
        }),
        200
      )
    }

    function reportBase(orgId: string): string {
      return `/opportunity/organizations/${orgId}/crm/pipeline/report`
    }

    it("reports win rate, average deal size and aging (DEAL-P4-01, DEAL-AC9)", async () => {
      const { owner, org } = await createCrmTenant()

      await winDeal(owner, org, { amountMinor: "1000" })
      await winDeal(owner, org, { amountMinor: "3000" })
      await loseDeal(owner, org)
      await createOpportunity(owner, org)

      const report = expectOk(
        await owner.api.get<PipelineReportResponse>(reportBase(org.id)),
        200
      )
      expect(report.winRate).toEqual({
        won: 2,
        lost: 1,
        rate: 0.6667,
        byOwner: [{ ownerId: owner.id, won: 2, lost: 1, rate: 0.6667 }],
      })
      expect(report.averageDealSize).toEqual([
        { currencyCode: "USD", averageAmountMinor: "2000", count: 2 },
      ])
      // Only the still-open deal ages, created just now.
      expect(report.aging.byAge).toEqual([
        { bucket: "0-7", count: 1 },
        { bucket: "8-30", count: 0 },
        { bucket: "31-90", count: 0 },
        { bucket: "90+", count: 0 },
      ])
      expect(report.aging.byStageAge).toEqual(report.aging.byAge)
    })

    it("restricts the closed period with from/to and rejects from after to (DEAL-P4-01)", async () => {
      const { owner, org } = await createCrmTenant()
      const { db } = await import("../../db.js")

      const oldWin = await winDeal(owner, org, { amountMinor: "1000" })
      // Backdate both closes (arrange-only: the API always stamps `won_at`
      // with now): the first falls outside the queried period, the second
      // inside it, so the range selects exactly one win.
      await db
        .update(crmOpportunities)
        .set({ wonAt: new Date("2026-01-05T10:00:00Z") })
        .where(eq(crmOpportunities.id, oldWin.id))
      const mayWin = await winDeal(owner, org, { amountMinor: "4000" })
      await db
        .update(crmOpportunities)
        .set({ wonAt: new Date("2026-05-15T10:00:00Z") })
        .where(eq(crmOpportunities.id, mayWin.id))

      const report = expectOk(
        await owner.api.get<PipelineReportResponse>(reportBase(org.id), {
          query: { from: "2026-05-01", to: "2026-05-31" },
        }),
        200
      )
      expect(report.winRate.won).toBe(1)
      expect(report.averageDealSize).toEqual([
        { currencyCode: "USD", averageAmountMinor: "4000", count: 1 },
      ])

      await expectFailure(
        await owner.api.get<PipelineReportResponse>(reportBase(org.id), {
          query: { from: "2026-05-31", to: "2026-05-01" },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })

    it("derives days-in-stage from the audit trail, not from creation (DEAL-P4-01, DEAL-AC9)", async () => {
      const { owner, org } = await createCrmTenant()
      const { db } = await import("../../db.js")
      const base = opportunityBase(org.id)

      const deal = await createOpportunity(owner, org)
      // Created 40 days ago (arrange-only), moved to QUALIFICATION just now.
      await db
        .update(crmOpportunities)
        .set({ createdAt: new Date(Date.now() - 40 * 86_400_000) })
        .where(eq(crmOpportunities.id, deal.id))
      await expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/advance`, {
          json: { stage: "QUALIFICATION" },
        }),
        200
      )

      const report = expectOk(
        await owner.api.get<PipelineReportResponse>(reportBase(org.id)),
        200
      )
      expect(report.aging.byAge).toEqual([
        { bucket: "0-7", count: 0 },
        { bucket: "8-30", count: 0 },
        { bucket: "31-90", count: 1 },
        { bucket: "90+", count: 0 },
      ])
      expect(report.aging.byStageAge).toEqual([
        { bucket: "0-7", count: 1 },
        { bucket: "8-30", count: 0 },
        { bucket: "31-90", count: 0 },
        { bucket: "90+", count: 0 },
      ])
    })
  })

  /* ------------------------------------------------------------------ Disable / re-enable (DEAL-P4-02) */
  describe("disable and re-enable", () => {
    it("rejects every write while crm is disabled, keeps reads and data, and re-enabling restores the exact prior state (DEAL-AC7)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)

      const deal = await createOpportunity(owner, org)
      await expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/advance`, {
          json: { stage: "QUALIFICATION" },
        }),
        200
      )
      const before = expectOk(
        await owner.api.get<OpportunityDto>(`${base}/${deal.id}`),
        200
      )
      expect(before.stage).toBe("QUALIFICATION")

      await disableCrm(org.id)

      // Every write is rejected with CRM_MODULE_DISABLED. (No lead can be
      // created while CRM is disabled — lead writes are gated too — so the
      // rejected create reuses the existing deal's lead.)
      await expectFailure(
        await owner.api.post(base, {
          json: {
            leadId: before.leadId,
            title: "Locked",
            ownerId: owner.id,
            currencyCode: "USD",
          },
        }),
        403,
        OpportunityErrorCode.CRM_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.patch(`${base}/${deal.id}`, {
          json: { title: "Locked" },
        }),
        403,
        OpportunityErrorCode.CRM_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/advance`, {
          json: { stage: "PROPOSAL" },
        }),
        403,
        OpportunityErrorCode.CRM_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/win`),
        403,
        OpportunityErrorCode.CRM_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/lose`, {
          json: { reason: "x" },
        }),
        403,
        OpportunityErrorCode.CRM_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/reopen`),
        403,
        OpportunityErrorCode.CRM_MODULE_DISABLED
      )

      // Reads stay open and the data is untouched.
      const retained = expectOk(
        await owner.api.get<OpportunityDto>(`${base}/${deal.id}`),
        200
      )
      expect(retained).toEqual(before)
      const list = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.items.map((d) => d.id)).toContain(deal.id)

      // Re-enabling restores the exact prior state: the same deal, same
      // stage and amount, writable again.
      await enableCrm(org.id)
      const restored = expectOk(
        await owner.api.get<OpportunityDto>(`${base}/${deal.id}`),
        200
      )
      expect(restored).toEqual(before)
      const updated = expectOk(
        await owner.api.patch<OpportunityDto>(`${base}/${deal.id}`, {
          json: { title: `${before.title} — resumed` },
        }),
        200
      )
      expect(updated.stage).toBe("QUALIFICATION")
      expect(updated.amountMinor).toBe(before.amountMinor)
      const moved = expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/advance`, {
          json: { stage: "PROPOSAL" },
        }),
        200
      )
      expect(moved.stage).toBe("PROPOSAL")
    })
  })

  /* ------------------------------------------------------------------ Sales disabled (DEAL-P4-02) */
  describe("sales disabled", () => {
    it("runs the full deal flow with Sales disabled and creates no Sales document (DEAL-AC8)", async () => {
      const { owner, org } = await createCrmTenant()
      await disableSales(org.id)
      const base = opportunityBase(org.id)

      const lead = await createLead(owner, org)
      const deal = expectOk(
        await owner.api.post<OpportunityDto>(base, {
          json: {
            leadId: lead.id,
            title: `No Sales ${uniqueId()}`,
            amountMinor: "5000",
            currencyCode: "USD",
            ownerId: owner.id,
          },
        }),
        201
      )
      await advanceToNegotiation(owner, org, deal.id)
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/qualify`),
        200
      )
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/convert`),
        200
      )
      const won = expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/win`),
        200
      )
      expect(won.stage).toBe("WON")

      // No Sales document exists for the org.
      const orders = expectOk(
        await owner.api.get<SalesOrderOffsetListResponse>(
          `/salesOrder/organizations/${org.id}/sales-orders`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(orders.total).toBe(0)
    })
  })

  /* ------------------------------------------------------------------ Conflicts & Validation */
  describe("conflicts and validation", () => {
    it("returns 404 CRM_OPPORTUNITY_NOT_FOUND for unknown ids on every id route", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const unknown = randomUUID()

      await expectFailure(
        await owner.api.get(`${base}/${unknown}`),
        404,
        OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.patch(`${base}/${unknown}`, {
          json: { title: "x" },
        }),
        404,
        OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/advance`, {
          json: { stage: "QUALIFICATION" },
        }),
        404,
        OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/win`),
        404,
        OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/lose`, {
          json: { reason: "x" },
        }),
        404,
        OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/reopen`),
        404,
        OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND
      )
    })

    it("returns 404 CRM_LEAD_NOT_FOUND when creating for an unknown lead", async () => {
      const { owner, org } = await createCrmTenant()
      await expectFailure(
        await owner.api.post(opportunityBase(org.id), {
          json: {
            leadId: randomUUID(),
            title: "Ghost lead",
            ownerId: owner.id,
            currencyCode: "USD",
          },
        }),
        404,
        OpportunityErrorCode.CRM_LEAD_NOT_FOUND
      )
    })

    it("rejects stage and leadId in the update body with 409 (DEAL-R6, DEAL-R2)", async () => {
      const { owner, org } = await createCrmTenant()
      const deal = await createOpportunity(owner, org)
      const base = opportunityBase(org.id)

      await expectFailure(
        await owner.api.patch(`${base}/${deal.id}`, {
          json: { stage: "WON" },
        }),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )
      await expectFailure(
        await owner.api.patch(`${base}/${deal.id}`, {
          json: { leadId: randomUUID() },
        }),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )
      // A stage key alongside a valid field is still rejected.
      await expectFailure(
        await owner.api.patch(`${base}/${deal.id}`, {
          json: { title: "Sneaky", stage: "QUALIFICATION" },
        }),
        409,
        OpportunityErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("rejects malformed create bodies with 422 VALIDATION_ERROR", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const lead = await createLead(owner, org)

      // Missing required leadId.
      await expectFailure(
        await owner.api.post(base, { json: { title: "No lead" } }),
        422,
        "VALIDATION_ERROR"
      )
      // Decimal amount is not a digit string of minor units.
      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: lead.id, title: "Decimal", amountMinor: "12.50" },
        }),
        422,
        "VALIDATION_ERROR"
      )
      // 16 digits exceeds the 15-digit cap.
      await expectFailure(
        await owner.api.post(base, {
          json: {
            leadId: lead.id,
            title: "Too big",
            amountMinor: "9999999999999999",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
      // Bad currency shape.
      await expectFailure(
        await owner.api.post(base, {
          json: {
            leadId: lead.id,
            title: "Bad currency",
            currencyCode: "usd",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
      // Unknown stage in the advance body.
      const deal = await createOpportunity(owner, org)
      await expectFailure(
        await owner.api.post(`${base}/${deal.id}/advance`, {
          json: { stage: "DREAMING" },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })

    it("rejects a missing lose reason with 422 VALIDATION_ERROR", async () => {
      // The route schema requires a non-empty reason, so the schema-level
      // 422 fires before the service-level CRM_LOST_REASON_REQUIRED
      // (covered by the service unit tests).
      const { owner, org } = await createCrmTenant()
      const deal = await createOpportunity(owner, org)
      await advanceToNegotiation(owner, org, deal.id)
      await expectFailure(
        await owner.api.post(`${opportunityBase(org.id)}/${deal.id}/lose`, {
          json: {},
        }),
        422,
        "VALIDATION_ERROR"
      )
      await expectFailure(
        await owner.api.post(`${opportunityBase(org.id)}/${deal.id}/lose`, {
          json: { reason: "   " },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })
  })

  /* ------------------------------------------------------------------ Listing */
  describe("listing", () => {
    it("paginates, filters by stage/owner/lead/party/close-date, and searches", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const id = uniqueId()

      const leadA = await createLead(owner, org)
      const first = expectOk(
        await owner.api.post<OpportunityDto>(base, {
          json: {
            leadId: leadA.id,
            title: `Zebra ${id}`,
            amountMinor: "100",
            currencyCode: "USD",
            ownerId: owner.id,
            expectedCloseDate: "2027-01-15",
          },
        }),
        201
      )
      const leadB = await createLead(owner, org)
      const second = expectOk(
        await owner.api.post<OpportunityDto>(base, {
          json: {
            leadId: leadB.id,
            title: `Apple ${id}`,
            amountMinor: "200",
            currencyCode: "USD",
            ownerId: owner.id,
            expectedCloseDate: "2027-03-15",
          },
        }),
        201
      )
      await expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${second.id}/advance`, {
          json: { stage: "QUALIFICATION" },
        }),
        200
      )

      const page1 = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 1 },
        }),
        200
      )
      expect(page1.total).toBe(2)
      expect(page1.items).toHaveLength(1)

      const qualified = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, stage: "QUALIFICATION" },
        }),
        200
      )
      expect(qualified.total).toBe(1)
      expect(qualified.items[0]?.id).toBe(second.id)

      const byLead = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, leadId: leadA.id },
        }),
        200
      )
      expect(byLead.total).toBe(1)
      expect(byLead.items[0]?.id).toBe(first.id)

      const byOwner = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, ownerId: owner.id },
        }),
        200
      )
      expect(byOwner.total).toBe(2)

      const byCloseFrom = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, closeFrom: "2027-02-01" },
        }),
        200
      )
      expect(byCloseFrom.total).toBe(1)
      expect(byCloseFrom.items[0]?.id).toBe(second.id)

      const byCloseTo = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, closeTo: "2027-02-01" },
        }),
        200
      )
      expect(byCloseTo.total).toBe(1)
      expect(byCloseTo.items[0]?.id).toBe(first.id)

      const searched = expectOk(
        await owner.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, search: `zebra ${id}` },
        }),
        200
      )
      expect(searched.total).toBe(1)
      expect(searched.items[0]?.id).toBe(first.id)
    })

    it("cursor-paginates options and searches them", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const id = uniqueId()

      const first = await createOpportunity(owner, org, {
        title: `Opt A ${id}`,
      })
      const second = await createOpportunity(owner, org, {
        title: `Opt B ${id}`,
      })

      const page1 = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 1 },
        }),
        200
      )
      expect(page1.items).toHaveLength(1)
      expect(page1.nextCursor).not.toBeNull()

      const page2 = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 1, cursor: page1.nextCursor ?? undefined },
        }),
        200
      )
      expect(page2.items).toHaveLength(1)
      expect(page2.items[0]?.id).not.toBe(page1.items[0]?.id)
      expect([first.id, second.id]).toContain(page2.items[0]?.id)

      const searched = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 10, search: `opt b ${id}` },
        }),
        200
      )
      expect(searched.items.map((o) => o.id)).toEqual([second.id])
    })
  })

  /* ------------------------------------------------------------------ Tenant Isolation */
  describe("tenant isolation", () => {
    it("keeps Org A's deal out of Org B's list, options and get", async () => {
      const { owner: ownerA, org: orgA } = await createCrmTenant()
      const { owner: ownerB, org: orgB } = await createCrmTenant()

      const dealA = await createOpportunity(ownerA, orgA)

      // Owner B cannot read it (403, not 404: existence is not hidden).
      await expectFailure(
        await ownerB.api.get(`${opportunityBase(orgA.id)}/${dealA.id}`),
        403
      )

      const listB = expectOk(
        await ownerB.api.get<OpportunityOffsetListResponse>(
          opportunityBase(orgB.id),
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(listB.items.map((d) => d.id)).not.toContain(dealA.id)

      const optionsB = expectOk(
        await ownerB.api.get<OptionListResponse>(
          `${opportunityBase(orgB.id)}/options`,
          { query: { limit: 10 } }
        ),
        200
      )
      expect(optionsB.items.map((o) => o.id)).not.toContain(dealA.id)

      const pipelineB = expectOk(
        await ownerB.api.get<PipelineResponse>(
          `/opportunity/organizations/${orgB.id}/crm/pipeline`
        ),
        200
      )
      expect(pipelineB.items.map((d) => d.id)).not.toContain(dealA.id)
    })
  })

  /* ------------------------------------------------------------------ Audit trail (DEAL-AC9) */
  describe("audit trail", () => {
    async function auditRows(orgId: string, resourceId: string) {
      return db
        .select()
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, orgId),
            eq(organizationActivityLogs.resourceId, resourceId)
          )
        )
        .orderBy(asc(organizationActivityLogs.createdAt))
    }

    it("writes one audit row per mutation with actor, org, entity and previous/new values", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)

      // Deal 1: create -> update -> advance x3 -> lose -> reopen.
      const deal = await createOpportunity(owner, org)
      const updatedTitle = `Renamed Deal ${uniqueId()}`
      await expectOk(
        await owner.api.patch<OpportunityDto>(`${base}/${deal.id}`, {
          json: { title: updatedTitle },
        }),
        200
      )
      await advanceToNegotiation(owner, org, deal.id)
      await expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/lose`, {
          json: { reason: "Budget frozen" },
        }),
        200
      )
      await expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${deal.id}/reopen`),
        200
      )

      const rows = await auditRows(org.id, deal.id)
      // One row per mutation, nothing else (lead rows carry the lead id).
      expect(rows).toHaveLength(7)
      expect(rows.map((r) => r.action).sort()).toEqual(
        [
          OPPORTUNITY_AUDIT_EVENTS.CREATED,
          OPPORTUNITY_AUDIT_EVENTS.UPDATED,
          OPPORTUNITY_AUDIT_EVENTS.ADVANCED,
          OPPORTUNITY_AUDIT_EVENTS.ADVANCED,
          OPPORTUNITY_AUDIT_EVENTS.ADVANCED,
          OPPORTUNITY_AUDIT_EVENTS.LOST,
          OPPORTUNITY_AUDIT_EVENTS.REOPENED,
        ].sort()
      )
      for (const row of rows) {
        expect(row.orgId).toBe(org.id)
        expect(row.actorId).toBe(owner.id)
        expect(row.resource).toBe("opportunity")
        expect(row.resourceId).toBe(deal.id)
      }
      const byAction = (action: string) =>
        rows.filter((r) => r.action === action)
      expect(byAction(OPPORTUNITY_AUDIT_EVENTS.CREATED)).toHaveLength(1)
      expect(byAction(OPPORTUNITY_AUDIT_EVENTS.CREATED)[0]!.metadata).toEqual(
        {}
      )
      expect(byAction(OPPORTUNITY_AUDIT_EVENTS.UPDATED)[0]!.metadata).toEqual({
        changedFields: ["title"],
      })
      expect(
        byAction(OPPORTUNITY_AUDIT_EVENTS.ADVANCED).map((r) => r.metadata)
      ).toEqual(
        expect.arrayContaining([
          { from: "PROSPECTING", to: "QUALIFICATION" },
          { from: "QUALIFICATION", to: "PROPOSAL" },
          { from: "PROPOSAL", to: "NEGOTIATION" },
        ])
      )
      expect(byAction(OPPORTUNITY_AUDIT_EVENTS.LOST)[0]!.metadata).toEqual({
        from: "NEGOTIATION",
        to: "LOST",
      })
      expect(byAction(OPPORTUNITY_AUDIT_EVENTS.REOPENED)[0]!.metadata).toEqual({
        from: "LOST",
        to: "NEGOTIATION",
      })
      // Metadata holds ids and field names only — no personal data, no titles.
      const metadataJson = JSON.stringify(rows.map((r) => r.metadata))
      expect(metadataJson).not.toContain(updatedTitle)
      expect(metadataJson).not.toContain("Budget frozen")

      // Deal 2: the win path writes a won row with the transition.
      const winner = await createOpportunity(owner, org)
      await advanceToNegotiation(owner, org, winner.id)
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${winner.leadId}/qualify`),
        200
      )
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${winner.leadId}/convert`),
        200
      )
      await expectOk(
        await owner.api.post<OpportunityDto>(`${base}/${winner.id}/win`),
        200
      )
      const winRows = await auditRows(org.id, winner.id)
      expect(winRows.map((r) => r.action).sort()).toEqual(
        [
          OPPORTUNITY_AUDIT_EVENTS.CREATED,
          OPPORTUNITY_AUDIT_EVENTS.ADVANCED,
          OPPORTUNITY_AUDIT_EVENTS.ADVANCED,
          OPPORTUNITY_AUDIT_EVENTS.ADVANCED,
          OPPORTUNITY_AUDIT_EVENTS.WON,
        ].sort()
      )
      expect(
        winRows.find((r) => r.action === OPPORTUNITY_AUDIT_EVENTS.WON)!.metadata
      ).toEqual({ from: "NEGOTIATION", to: "WON" })
    })
  })

  /* ------------------------------------------------------------------ Concurrency (TEST-PLAN §3.8) */
  describe("concurrency", () => {
    it("lets exactly one of two parallel wins succeed and reconciles to a single WON deal", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const deal = await createOpportunity(owner, org)
      await advanceToNegotiation(owner, org, deal.id)
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${deal.leadId}/qualify`),
        200
      )
      await expectOk(
        await owner.api.post(`${leadBase(org.id)}/${deal.leadId}/convert`),
        200
      )

      const [first, second] = await Promise.all([
        owner.api.post<OpportunityDto>(`${base}/${deal.id}/win`),
        owner.api.post<OpportunityDto>(`${base}/${deal.id}/win`),
      ])
      const [won, refused] =
        first.status === 200 ? [first, second] : [second, first]
      expect(won.status).toBe(200)
      expect(refused.status).toBe(409)
      expect(refused.body.success).toBe(false)
      if (!refused.body.success) {
        expect(refused.body.code).toBe(
          OpportunityErrorCode.CRM_INVALID_TRANSITION
        )
      }

      // Reconciliation: exactly one WON row, one won_at, one won audit row.
      const reconciled = expectOk(
        await owner.api.get<OpportunityDto>(`${base}/${deal.id}`),
        200
      )
      expect(reconciled.stage).toBe("WON")
      expect(reconciled.wonAt).not.toBeNull()
      const wonRows = await db
        .select()
        .from(crmOpportunities)
        .where(
          and(
            eq(crmOpportunities.id, deal.id),
            eq(crmOpportunities.stage, "WON")
          )
        )
      expect(wonRows).toHaveLength(1)
      const auditWon = await db
        .select()
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, org.id),
            eq(organizationActivityLogs.resourceId, deal.id),
            eq(organizationActivityLogs.action, OPPORTUNITY_AUDIT_EVENTS.WON)
          )
        )
      expect(auditWon).toHaveLength(1)
    })
  })

  /* ------------------------------------------------------------------ Permission matrix (TEST-PLAN §3.2) */
  describe("permission matrix", () => {
    /** A signed-in managed member whose only permissions are the given keys. */
    async function memberWithPermissions(
      orgId: string,
      keys: PermissionKey[]
    ): Promise<TestUser> {
      const user = await createUser(t.app)
      const [m] = await db
        .insert(organizationUsers)
        .values({
          orgId,
          userId: user.id,
          type: "managed",
          username: `m${uniqueId()}`,
        })
        .returning()
      const [role] = await db
        .insert(roles)
        .values({ orgId, name: `Test ${uniqueId()}` })
        .returning()
      if (keys.length) {
        await db.insert(rolePermissions).values(
          keys.map((key) => ({
            roleId: role!.id,
            effect: "allow" as const,
            ...parsePermissionKey(key),
          })) as never
        )
      }
      await db
        .insert(organizationUserRoles)
        .values({ orgId, orgUserId: m!.id, roleId: role!.id })
      return user
    }

    it("lets a viewer read deals but refuses every write with ROLE_PERMISSION_DENIED", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const deal = await createOpportunity(owner, org)
      const lead = await createLead(owner, org)
      const viewer = await memberWithPermissions(org.id, [
        "list:opportunity",
        "read:opportunity",
      ])

      // Reads: 200, and the list actually contains the deal.
      const list = expectOk(
        await viewer.api.get<OpportunityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.items.map((d) => d.id)).toContain(deal.id)
      expectOk(
        await viewer.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 10 },
        }),
        200
      )
      expectOk(await viewer.api.get<OpportunityDto>(`${base}/${deal.id}`), 200)
      expectOk(
        await viewer.api.get<PipelineResponse>(
          `/opportunity/organizations/${org.id}/crm/pipeline`
        ),
        200
      )
      expectOk(
        await viewer.api.get<PipelineReportResponse>(
          `/opportunity/organizations/${org.id}/crm/pipeline/report`
        ),
        200
      )

      // Writes: 403 ROLE_PERMISSION_DENIED on every route.
      const writes = [
        () =>
          viewer.api.post(base, {
            json: {
              leadId: lead.id,
              title: "Nope",
              ownerId: viewer.id,
              currencyCode: "USD",
            },
          }),
        () =>
          viewer.api.patch(`${base}/${deal.id}`, { json: { title: "Nope" } }),
        () =>
          viewer.api.post(`${base}/${deal.id}/advance`, {
            json: { stage: "QUALIFICATION" },
          }),
        () => viewer.api.post(`${base}/${deal.id}/win`),
        () =>
          viewer.api.post(`${base}/${deal.id}/lose`, {
            json: { reason: "Nope" },
          }),
        () => viewer.api.post(`${base}/${deal.id}/reopen`),
      ]
      for (const write of writes) {
        expectFailure(await write(), 403, RoleErrorCode.ROLE_PERMISSION_DENIED)
      }
    })

    it("refuses a member with no permissions on every deal route", async () => {
      const { owner, org } = await createCrmTenant()
      const base = opportunityBase(org.id)
      const deal = await createOpportunity(owner, org)
      const nobody = await memberWithPermissions(org.id, [])

      const calls = [
        () => nobody.api.get(base),
        () => nobody.api.get(`${base}/options`),
        () => nobody.api.get(`${base}/${deal.id}`),
        () =>
          nobody.api.get(`/opportunity/organizations/${org.id}/crm/pipeline`),
        () =>
          nobody.api.get(
            `/opportunity/organizations/${org.id}/crm/pipeline/report`
          ),
        () =>
          nobody.api.post(base, {
            json: {
              leadId: randomUUID(),
              title: "Nope",
              ownerId: nobody.id,
              currencyCode: "USD",
            },
          }),
      ]
      for (const call of calls) {
        expectFailure(await call(), 403, RoleErrorCode.ROLE_PERMISSION_DENIED)
      }
    })
  })
})
