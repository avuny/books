import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import type {
  ActivityDto,
  ActivityOffsetListResponse,
  FollowUpQueueReport,
} from "@avuny/contracts/activity"
import { ActivityErrorCode } from "@avuny/contracts/activity"
import type { OptionListResponse } from "@avuny/contracts"
import type { LeadDto } from "@avuny/contracts/lead"
import type { OpportunityDto } from "@avuny/contracts/opportunity"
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
const FUTURE_DUE = "2999-01-01T10:00:00Z"
const PAST_DUE = "2000-01-01T10:00:00Z"

describe("activity routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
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

  function activityBase(orgId: string): string {
    return `/activity/organizations/${orgId}/crm/activities`
  }

  function leadBase(orgId: string): string {
    return `/lead/organizations/${orgId}/crm/leads`
  }

  function opportunityBase(orgId: string): string {
    return `/opportunity/organizations/${orgId}/crm/opportunities`
  }

  async function createLead(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<LeadDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<LeadDto>(leadBase(org.id), {
        json: {
          ownerId: owner.id,
          contactName: `Lead ${id}`,
          email: `lead-${id}@example.com`,
          phone: "+44 20 7946 0958",
          source: "REFERRAL",
          ...overrides,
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

  async function createActivity(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<ActivityDto> {
    const lead = await createLead(owner, org)
    const id = uniqueId()
    return expectOk(
      await owner.api.post<ActivityDto>(activityBase(org.id), {
        json: {
          leadId: lead.id,
          type: "TASK",
          title: `Task ${id}`,
          dueAt: FUTURE_DUE,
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
        await owner.api.post<OpportunityDto>(`${base}/${opportunityId}/advance`, {
          json: { stage },
        }),
        200
      )
    }
  }

  async function assertNoSalesDocuments(
    owner: TestUser,
    org: TestOrganization
  ): Promise<void> {
    const orders = expectOk(
      await owner.api.get<{ total: number }>(
        `/salesOrder/organizations/${org.id}/sales-orders`,
        { query: { page: 1, pageSize: 20 } }
      ),
      200
    )
    expect(orders.total).toBe(0)
    const invoices = expectOk(
      await owner.api.get<{ items: unknown[] }>(
        `/salesInvoice/organizations/${org.id}/sales-invoices`
      ),
      200
    )
    expect(invoices.items).toHaveLength(0)
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every activity route without a token", async () => {
      const base = activityBase(ZERO_ORG)
      const activityId = randomUUID()
      expectFailure(await t.anonymous.get(base), 401)
      expectFailure(await t.anonymous.get(`${base}/options`), 401)
      expectFailure(await t.anonymous.get(`${base}/reports/follow-ups`), 401)
      expectFailure(await t.anonymous.post(base, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${base}/${activityId}`), 401)
      expectFailure(
        await t.anonymous.patch(`${base}/${activityId}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${base}/${activityId}`), 401)
      expectFailure(
        await t.anonymous.post(`${base}/${activityId}/complete`, { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.post(`${base}/${activityId}/cancel`, { json: {} }),
        401
      )
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createCrmTenant()
      const outsider = await createUser(t.app)
      const activity = await createActivity(owner, org)
      const base = activityBase(org.id)

      // Reads: 403 (the permission check runs before any data is touched).
      expectFailure(await outsider.api.get(base), 403)
      expectFailure(await outsider.api.get(`${base}/options`), 403)
      expectFailure(await outsider.api.get(`${base}/reports/follow-ups`), 403)
      expectFailure(await outsider.api.get(`${base}/${activity.id}`), 403)

      // Writes: 403, including lifecycle transitions.
      expectFailure(
        await outsider.api.post(base, {
          json: { leadId: randomUUID(), type: "NOTE", title: "Nope" },
        }),
        403
      )
      expectFailure(
        await outsider.api.patch(`${base}/${activity.id}`, {
          json: { title: "Nope" },
        }),
        403
      )
      expectFailure(await outsider.api.delete(`${base}/${activity.id}`), 403)
      expectFailure(
        await outsider.api.post(`${base}/${activity.id}/complete`, { json: {} }),
        403
      )
      expectFailure(
        await outsider.api.post(`${base}/${activity.id}/cancel`, { json: {} }),
        403
      )
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while crm is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes crm, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createCrmTenant()
      await disableCrm(org.id)
      const base = activityBase(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: randomUUID(), type: "NOTE", title: "Locked Out" },
        }),
        403,
        ActivityErrorCode.CRM_MODULE_DISABLED
      )

      // Reads are NOT gated: data stays readable while disabled.
      const list = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(0)
    })

    it("retains data while disabled and restores writes on re-enable (ACT-AC6)", async () => {
      const { owner, org } = await createCrmTenant()
      const activity = await createActivity(owner, org)
      const base = activityBase(org.id)

      await disableCrm(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: randomUUID(), type: "NOTE", title: "Still Locked" },
        }),
        403,
        ActivityErrorCode.CRM_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${base}/${activity.id}/complete`, { json: {} }),
        403,
        ActivityErrorCode.CRM_MODULE_DISABLED
      )

      // Reads stay open and see the exact prior rows.
      const fetched = expectOk(
        await owner.api.get<ActivityDto>(`${base}/${activity.id}`),
        200
      )
      expect(fetched).toMatchObject({ id: activity.id, status: "OPEN" })

      // Re-enable restores the exact prior state: same row, writes work.
      await enableCrm(org.id)
      const updated = expectOk(
        await owner.api.patch<ActivityDto>(`${base}/${activity.id}`, {
          json: { title: "Task Re-enabled" },
        }),
        200
      )
      expect(updated.title).toBe("Task Re-enabled")
    })
  })

  /* ------------------------------------------------------------------ Sales disabled */
  describe("sales disabled", () => {
    it("runs create → complete with Sales disabled (ACT-AC7)", async () => {
      const { owner, org } = await createCrmTenant()
      await disableSales(org.id)
      const activity = await createActivity(owner, org)

      const completed = expectOk(
        await owner.api.post<ActivityDto>(
          `${activityBase(org.id)}/${activity.id}/complete`,
          { json: { outcome: "Done with Sales off" } }
        ),
        200
      )
      expect(completed.status).toBe("COMPLETED")
      expect(completed.outcome).toBe("Done with Sales off")
    })
  })

  /* ------------------------------------------------------------------ Lifecycle */
  describe("lifecycle", () => {
    it("creates on a lead and on a deal, then get → list → options → update → delete", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)

      // A NOTE on a lead is created COMPLETED (ACT-D1: non-TASK created COMPLETED).
      const lead = await createLead(owner, org)
      const note = expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: { leadId: lead.id, type: "NOTE", title: "First call", body: "Spoke to them" },
        }),
        201
      )
      expect(note).toMatchObject({
        leadId: lead.id,
        opportunityId: null,
        type: "NOTE",
        status: "COMPLETED",
      })
      expect(note.completedAt).not.toBeNull()
      expect(note.dueAt).not.toBeNull()
      // Assignee defaults to the parent record's owner (ACT-D1 / D-CRM-6).
      expect(note.assigneeId).toBe(lead.ownerId)

      // A TASK on a deal starts OPEN with the given due date.
      const deal = await createOpportunity(owner, org)
      const task = expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: {
            opportunityId: deal.id,
            type: "TASK",
            title: "Send proposal",
            dueAt: FUTURE_DUE,
          },
        }),
        201
      )
      expect(task).toMatchObject({
        opportunityId: deal.id,
        leadId: null,
        type: "TASK",
        status: "OPEN",
        // Postgres timestamptz round-trips with milliseconds; the DTO
        // carries the ISO form, not the input literal.
        dueAt: new Date(FUTURE_DUE).toISOString(),
      })
      expect(task.assigneeId).toBe(deal.ownerId)

      // Get returns the same row.
      const fetched = expectOk(
        await owner.api.get<ActivityDto>(`${base}/${task.id}`),
        200
      )
      expect(fetched.id).toBe(task.id)

      // List: parent filters, type filter, completed filter.
      const all = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(all.total).toBe(2)
      const byLead = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, leadId: lead.id },
        }),
        200
      )
      expect(byLead.total).toBe(1)
      expect(byLead.items[0]?.id).toBe(note.id)
      const byDeal = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, opportunityId: deal.id },
        }),
        200
      )
      expect(byDeal.total).toBe(1)
      const tasks = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, type: "TASK" },
        }),
        200
      )
      expect(tasks.total).toBe(1)
      const completed = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, completed: true },
        }),
        200
      )
      expect(completed.total).toBe(1)
      expect(completed.items[0]?.id).toBe(note.id)

      // Options returns both activities by title.
      const options = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`),
        200
      )
      expect(options.items.map((o) => o.name).sort()).toEqual([
        "First call",
        "Send proposal",
      ])

      // Update changes the title; the row stays OPEN.
      const updated = expectOk(
        await owner.api.patch<ActivityDto>(`${base}/${task.id}`, {
          json: { title: "Send proposal v2" },
        }),
        200
      )
      expect(updated.title).toBe("Send proposal v2")
      expect(updated.status).toBe("OPEN")

      // Delete soft-deletes; the row disappears from list/get.
      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(`${base}/${task.id}`),
        200
      )
      expect(deleted.id).toBe(task.id)
      await expectFailure(
        await owner.api.get(`${base}/${task.id}`),
        404,
        ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND
      )
      const afterDelete = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(afterDelete.total).toBe(1)
    })

    it("supports overdue and search filters", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const lead = await createLead(owner, org)

      await expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: {
            leadId: lead.id,
            type: "TASK",
            title: "Overdue call",
            dueAt: PAST_DUE,
          },
        }),
        201
      )
      await expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: {
            leadId: lead.id,
            type: "TASK",
            title: "Future call",
            dueAt: FUTURE_DUE,
          },
        }),
        201
      )

      const overdue = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, overdue: true },
        }),
        200
      )
      expect(overdue.total).toBe(1)
      expect(overdue.items[0]?.title).toBe("Overdue call")

      const searched = expectOk(
        await owner.api.get<ActivityOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, search: "Future" },
        }),
        200
      )
      expect(searched.total).toBe(1)
    })
  })

  /* ------------------------------------------------------------------ Complete / cancel */
  describe("complete and cancel", () => {
    it("completes a task and creates exactly one follow-up in the same chain", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const task = await createActivity(owner, org)

      const completed = expectOk(
        await owner.api.post<ActivityDto>(`${base}/${task.id}/complete`, {
          json: {
            outcome: "Called, no answer",
            followUp: { title: "Call again", dueAt: FUTURE_DUE },
          },
        }),
        200
      )
      expect(completed).toMatchObject({
        id: task.id,
        status: "COMPLETED",
        outcome: "Called, no answer",
      })
      expect(completed.completedAt).not.toBeNull()
      expect(completed.followUpActivityId).not.toBeNull()

      // The follow-up is a new OPEN TASK on the same parent, assigned to
      // the completing user (ACT-D4).
      const followUp = expectOk(
        await owner.api.get<ActivityDto>(
          `${base}/${completed.followUpActivityId as string}`
        ),
        200
      )
      expect(followUp).toMatchObject({
        type: "TASK",
        status: "OPEN",
        title: "Call again",
        leadId: task.leadId,
        opportunityId: task.opportunityId,
        assigneeId: owner.id,
      })

      // Completing twice is rejected (409).
      await expectFailure(
        await owner.api.post(`${base}/${task.id}/complete`, { json: {} }),
        409,
        ActivityErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("cancels an open task with the reason stored in outcome", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const task = await createActivity(owner, org)

      const cancelled = expectOk(
        await owner.api.post<ActivityDto>(`${base}/${task.id}/cancel`, {
          json: { reason: "Client asked to stop" },
        }),
        200
      )
      expect(cancelled).toMatchObject({
        id: task.id,
        status: "CANCELLED",
        outcome: "Client asked to stop",
      })
      expect(cancelled.cancelledAt).not.toBeNull()

      // Cancelling twice is rejected (409).
      await expectFailure(
        await owner.api.post(`${base}/${task.id}/cancel`, { json: {} }),
        409,
        ActivityErrorCode.CRM_INVALID_TRANSITION
      )

      // A cancelled activity cannot be updated (409).
      await expectFailure(
        await owner.api.patch(`${base}/${task.id}`, { json: { title: "Too late" } }),
        409,
        ActivityErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("rejects complete/cancel on a non-task (409) and never moves the pipeline", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const deal = await createOpportunity(owner, org)
      const note = expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: { opportunityId: deal.id, type: "NOTE", title: "Deal note" },
        }),
        201
      )

      await expectFailure(
        await owner.api.post(`${base}/${note.id}/complete`, { json: {} }),
        409,
        ActivityErrorCode.CRM_INVALID_TRANSITION
      )
      await expectFailure(
        await owner.api.post(`${base}/${note.id}/cancel`, { json: {} }),
        409,
        ActivityErrorCode.CRM_INVALID_TRANSITION
      )

      // Completing a TASK on the deal leaves the pipeline stage untouched.
      const task = expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: {
            opportunityId: deal.id,
            type: "TASK",
            title: "Deal task",
            dueAt: FUTURE_DUE,
          },
        }),
        201
      )
      await expectOk(
        await owner.api.post<ActivityDto>(`${base}/${task.id}/complete`, {
          json: {},
        }),
        200
      )
      const dealAfter = expectOk(
        await owner.api.get<OpportunityDto>(
          `${opportunityBase(org.id)}/${deal.id}`
        ),
        200
      )
      expect(dealAfter.stage).toBe("PROSPECTING")
    })
  })

  /* ------------------------------------------------------------------ Domain errors */
  describe("domain errors", () => {
    it("requires exactly one parent", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const lead = await createLead(owner, org)
      const deal = await createOpportunity(owner, org)

      await expectFailure(
        await owner.api.post(base, {
          json: { type: "NOTE", title: "No parent" },
        }),
        422,
        ActivityErrorCode.CRM_ACTIVITY_PARENT_REQUIRED
      )
      await expectFailure(
        await owner.api.post(base, {
          json: {
            leadId: lead.id,
            opportunityId: deal.id,
            type: "NOTE",
            title: "Two parents",
          },
        }),
        422,
        ActivityErrorCode.CRM_ACTIVITY_PARENT_REQUIRED
      )

      // Both parent filters on list is a 422 — but from the query
      // schema's refine (VALIDATION_ERROR), not the service's
      // CRM_ACTIVITY_PARENT_REQUIRED: Zod validates before the handler
      // runs, so the service check is unreachable over HTTP here. The
      // service spec covers the domain code for direct callers.
      await expectFailure(
        await owner.api.get(base, {
          query: { leadId: lead.id, opportunityId: deal.id },
        }),
        422
      )
    })

    it("404s on an unknown parent", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: randomUUID(), type: "NOTE", title: "Ghost lead" },
        }),
        404,
        ActivityErrorCode.CRM_LEAD_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(base, {
          json: {
            opportunityId: randomUUID(),
            type: "NOTE",
            title: "Ghost deal",
          },
        }),
        404,
        ActivityErrorCode.CRM_OPPORTUNITY_NOT_FOUND
      )
    })

    it("requires a due date for a task and forbids clearing it", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const lead = await createLead(owner, org)

      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: lead.id, type: "TASK", title: "No due date" },
        }),
        422,
        ActivityErrorCode.CRM_ACTIVITY_DUE_REQUIRED
      )

      const task = await createActivity(owner, org)
      await expectFailure(
        await owner.api.patch(`${base}/${task.id}`, { json: { dueAt: null } }),
        422,
        ActivityErrorCode.CRM_ACTIVITY_DUE_REQUIRED
      )
    })

    it("rejects status and parent/type writes on PATCH (ACT-R4)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const task = await createActivity(owner, org)

      await expectFailure(
        await owner.api.patch(`${base}/${task.id}`, {
          json: { status: "COMPLETED" },
        }),
        409,
        ActivityErrorCode.CRM_INVALID_TRANSITION
      )
      await expectFailure(
        await owner.api.patch(`${base}/${task.id}`, {
          json: { completedAt: "2026-01-01T00:00:00Z" },
        }),
        409,
        ActivityErrorCode.CRM_INVALID_TRANSITION
      )
      await expectFailure(
        await owner.api.patch(`${base}/${task.id}`, {
          json: { leadId: randomUUID() },
        }),
        422,
        ActivityErrorCode.CRM_ACTIVITY_IMMUTABLE_FIELD
      )
      await expectFailure(
        await owner.api.patch(`${base}/${task.id}`, { json: { type: "NOTE" } }),
        422,
        ActivityErrorCode.CRM_ACTIVITY_IMMUTABLE_FIELD
      )
    })

    it("404s on unknown activity ids and 422s on invalid input", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const missing = randomUUID()

      await expectFailure(
        await owner.api.get(`${base}/${missing}`),
        404,
        ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.patch(`${base}/${missing}`, { json: { title: "x" } }),
        404,
        ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.delete(`${base}/${missing}`),
        404,
        ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${missing}/complete`, { json: {} }),
        404,
        ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${missing}/cancel`, { json: {} }),
        404,
        ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND
      )

      // Zod validation: empty title, unknown type, bad uuid.
      const lead = await createLead(owner, org)
      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: lead.id, type: "TASK", title: "", dueAt: FUTURE_DUE },
        }),
        422
      )
      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: lead.id, type: "SMOKE_SIGNAL", title: "x" },
        }),
        422
      )
      await expectFailure(
        await owner.api.post(base, {
          json: { leadId: "not-a-uuid", type: "NOTE", title: "x" },
        }),
        422
      )
    })
  })

  /* ------------------------------------------------- follow-up queue report */

  describe("follow-up queue report", () => {
    it("returns open buckets, completed count and volume by type (ACT-P5-01)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const reportBase = `${base}/reports/follow-ups`

      await createActivity(owner, org, { dueAt: PAST_DUE })
      const laterA = await createActivity(owner, org)
      await createActivity(owner, org)
      const lead = await createLead(owner, org)
      await expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: {
            leadId: lead.id,
            type: "NOTE",
            title: `Note ${uniqueId()}`,
            body: "Called, left a voicemail.",
          },
        }),
        201
      )

      // Complete one later TASK: it leaves the open queue and counts once.
      await expectOk(
        await owner.api.post<ActivityDto>(`${base}/${laterA.id}/complete`, {
          json: { outcome: "Done" },
        }),
        200
      )

      const report = expectOk(
        await owner.api.get<FollowUpQueueReport>(reportBase),
        200
      )
      expect(report.open).toEqual({
        overdue: 1,
        dueToday: 0,
        dueThisWeek: 0,
        later: 1,
      })
      expect(report.completed).toBe(1)
      expect(report.byType).toEqual([
        { type: "CALL", count: 0 },
        { type: "EMAIL", count: 0 },
        { type: "MEETING", count: 0 },
        { type: "NOTE", count: 1 },
        { type: "TASK", count: 3 },
      ])
      expect(report.from).toBeNull()
      expect(report.to).toBeNull()
    })

    it("restricts completed and byType to the period, and filters by assignee (ACT-P5-01)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const reportBase = `${base}/reports/follow-ups`

      const task = await createActivity(owner, org)
      await expectOk(
        await owner.api.post<ActivityDto>(`${base}/${task.id}/complete`, {
          json: {},
        }),
        200
      )

      // The period is an inclusive whole-day UTC window on created_at, so
      // derive both windows from the fixture's own creation day: the day
      // before it sees nothing, its own day sees the completed task. A
      // literal year goes stale every 1 January (#2262).
      const createdDay = task.createdAt.slice(0, 10)
      const dayBefore = new Date(`${createdDay}T00:00:00Z`)
      dayBefore.setUTCDate(dayBefore.getUTCDate() - 1)
      const empty = expectOk(
        await owner.api.get<FollowUpQueueReport>(reportBase, {
          query: {
            from: dayBefore.toISOString().slice(0, 10),
            to: dayBefore.toISOString().slice(0, 10),
          },
        }),
        200
      )
      expect(empty.completed).toBe(0)
      expect(empty.byType).toEqual([
        { type: "CALL", count: 0 },
        { type: "EMAIL", count: 0 },
        { type: "MEETING", count: 0 },
        { type: "NOTE", count: 0 },
        { type: "TASK", count: 0 },
      ])
      // The open queue is current state: the period does not shrink it.
      // (The one TASK here is already completed, so the queue is empty.)
      expect(empty.open).toEqual({
        overdue: 0,
        dueToday: 0,
        dueThisWeek: 0,
        later: 0,
      })

      const inPeriod = expectOk(
        await owner.api.get<FollowUpQueueReport>(reportBase, {
          query: { from: createdDay, to: createdDay },
        }),
        200
      )
      expect(inPeriod.completed).toBe(1)
      expect(inPeriod.byType.find((b) => b.type === "TASK")?.count).toBe(1)

      const mine = expectOk(
        await owner.api.get<FollowUpQueueReport>(reportBase, {
          query: { assigneeId: owner.id },
        }),
        200
      )
      expect(mine.completed).toBe(1)
      const nobody = expectOk(
        await owner.api.get<FollowUpQueueReport>(reportBase, {
          query: { assigneeId: randomUUID() },
        }),
        200
      )
      expect(nobody.completed).toBe(0)
      expect(nobody.open).toEqual({
        overdue: 0,
        dueToday: 0,
        dueThisWeek: 0,
        later: 0,
      })
    })

    it("rejects an inverted period and a bad date with 422, and reads while CRM is disabled", async () => {
      const { owner, org } = await createCrmTenant()
      const reportBase = `${activityBase(org.id)}/reports/follow-ups`

      await expectFailure(
        await owner.api.get(reportBase, {
          query: { from: "2026-02-01", to: "2026-01-01" },
        }),
        422
      )
      await expectFailure(
        await owner.api.get(reportBase, {
          query: { from: "2026-13-01" },
        }),
        422
      )

      // Reads are not module-gated (P1): the report works while CRM is off.
      await disableCrm(org.id)
      const report = expectOk(
        await owner.api.get<FollowUpQueueReport>(reportBase),
        200
      )
      expect(report.open).toEqual({
        overdue: 0,
        dueToday: 0,
        dueThisWeek: 0,
        later: 0,
      })
    })
  })

  /* ------------------------------------------- P4 regression (ACT-P4-01) */

  describe("P4 regression: conversion and win flows", () => {
    it("completing a TASK on a converted Lead leaves it CONVERTED and creates no Sales document", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const lead = await createLead(owner, org)
      await expectOk(
        await owner.api.post<LeadDto>(`${leadBase(org.id)}/${lead.id}/qualify`),
        200
      )
      const converted = expectOk(
        await owner.api.post<LeadDto>(
          `${leadBase(org.id)}/${lead.id}/convert`
        ),
        200
      )
      expect(converted.status).toBe("CONVERTED")
      expect(converted.convertedPartyId).not.toBeNull()

      const task = expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: {
            leadId: lead.id,
            type: "TASK",
            title: `Follow up ${uniqueId()}`,
            dueAt: FUTURE_DUE,
          },
        }),
        201
      )
      await expectOk(
        await owner.api.post<ActivityDto>(`${base}/${task.id}/complete`, {
          json: { outcome: "Called after conversion" },
        }),
        200
      )

      const after = expectOk(
        await owner.api.get<LeadDto>(`${leadBase(org.id)}/${lead.id}`),
        200
      )
      expect(after.status).toBe("CONVERTED")
      expect(after.convertedPartyId).toBe(converted.convertedPartyId)
      await assertNoSalesDocuments(owner, org)
    })

    it("completing a TASK on a won Opportunity leaves it WON and creates no Sales document", async () => {
      const { owner, org } = await createCrmTenant()
      const base = activityBase(org.id)
      const lead = await createLead(owner, org)
      const deal = await createOpportunity(owner, org, { leadId: lead.id })
      await advanceToNegotiation(owner, org, deal.id)

      await expectOk(
        await owner.api.post<LeadDto>(`${leadBase(org.id)}/${lead.id}/qualify`),
        200
      )
      const converted = expectOk(
        await owner.api.post<LeadDto>(
          `${leadBase(org.id)}/${lead.id}/convert`
        ),
        200
      )
      const won = expectOk(
        await owner.api.post<OpportunityDto>(
          `${opportunityBase(org.id)}/${deal.id}/win`
        ),
        200
      )
      expect(won.stage).toBe("WON")
      expect(won.partyId).toBe(converted.convertedPartyId)

      const task = expectOk(
        await owner.api.post<ActivityDto>(base, {
          json: {
            opportunityId: deal.id,
            type: "TASK",
            title: `Follow up ${uniqueId()}`,
            dueAt: FUTURE_DUE,
          },
        }),
        201
      )
      await expectOk(
        await owner.api.post<ActivityDto>(`${base}/${task.id}/complete`, {
          json: { outcome: "Called after the win" },
        }),
        200
      )

      const after = expectOk(
        await owner.api.get<OpportunityDto>(
          `${opportunityBase(org.id)}/${deal.id}`
        ),
        200
      )
      expect(after.stage).toBe("WON")
      await assertNoSalesDocuments(owner, org)
    })
  })
})
