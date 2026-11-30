import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import type {
  ActivityDto,
  ActivityOffsetListResponse,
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

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every activity route without a token", async () => {
      const base = activityBase(ZERO_ORG)
      const activityId = randomUUID()
      expectFailure(await t.anonymous.get(base), 401)
      expectFailure(await t.anonymous.get(`${base}/options`), 401)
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
      // Fresh org: crm is locked (no system plan includes it).
      const { owner, org } = await createUserWithOrganization(t.app)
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
})
