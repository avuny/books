import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { CampaignErrorCode } from "@avuny/contracts/campaign"
import type { CrmCampaign } from "@avuny/db"
import { createCampaignService } from "../campaign.service.js"
import type { DocumentQuotaPort } from "../campaign.types.js"
import {
  CAMPAIGN_TEST_NOW,
  FakeActivityLog,
  FakeModuleGate,
  FakePartyPort,
  FakePermissionChecker,
  createFakeCampaignRepository,
  makeCampaignRecipientRow,
  makeCampaignRow,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"

function setup(
  initial: CrmCampaign[] = [makeCampaignRow()],
  quota?: DocumentQuotaPort
) {
  const repository = createFakeCampaignRepository({ campaigns: initial })
  const permissions = new FakePermissionChecker(true)
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate({ crm: "enabled" })
  const party = new FakePartyPort()
  const service = createCampaignService({
    repository,
    permissions,
    activityLog,
    modules,
    party,
    ...(quota ? { quota } : {}),
  })
  return { service, repository, permissions, activityLog, modules, party }
}

const createInput = {
  name: "Spring launch",
  channel: "EMAIL" as const,
  ownerId: "owner-1",
}

describe("campaign service", () => {
  /* ---------------------------------------------------------- authorization */

  const requiredCalls = [
    [
      "create",
      (t: ReturnType<typeof setup>) =>
        t.service.create(ACTOR, ORG, createInput),
    ],
    [
      "get",
      (t: ReturnType<typeof setup>) => t.service.get(ACTOR, ORG, "campaign-1"),
    ],
    [
      "list",
      (t: ReturnType<typeof setup>) =>
        t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined }),
    ],
    [
      "listOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listOptions(ACTOR, ORG, { limit: 20, search: undefined }),
    ],
    [
      "update",
      (t: ReturnType<typeof setup>) =>
        t.service.update(ACTOR, ORG, "campaign-1", { name: "New" }),
    ],
    [
      "delete",
      (t: ReturnType<typeof setup>) => t.service.delete(ACTOR, ORG, "campaign-1"),
    ],
    [
      "restore",
      (t: ReturnType<typeof setup>) =>
        t.service.restore(ACTOR, ORG, "campaign-1"),
    ],
    [
      "activate",
      (t: ReturnType<typeof setup>) =>
        t.service.activate(ACTOR, ORG, "campaign-1"),
    ],
    [
      "complete",
      (t: ReturnType<typeof setup>) =>
        t.service.complete(ACTOR, ORG, "campaign-1"),
    ],
    [
      "cancel",
      (t: ReturnType<typeof setup>) =>
        t.service.cancel(ACTOR, ORG, "campaign-1"),
    ],
    [
      "listRecipients",
      (t: ReturnType<typeof setup>) =>
        t.service.listRecipients(ACTOR, ORG, "campaign-1", {
          page: 1,
          pageSize: 20,
        }),
    ],
    [
      "addRecipient",
      (t: ReturnType<typeof setup>) =>
        t.service.addRecipient(ACTOR, ORG, "campaign-1", {
          leadId: "lead-1",
        }),
    ],
    [
      "removeRecipient",
      (t: ReturnType<typeof setup>) =>
        t.service.removeRecipient(ACTOR, ORG, "campaign-1", "recipient-1"),
    ],
    [
      "getReport",
      (t: ReturnType<typeof setup>) =>
        t.service.getReport(ACTOR, ORG, "campaign-1"),
    ],
  ] as const

  it.each(requiredCalls)("denies %s without permission", async (_name, run) => {
    const t = setup()
    t.permissions.setAllow(false)

    const result = await run(t)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
    // Denied calls touch neither the repository nor the audit log.
    expect(t.repository.campaigns.size).toBe(1)
    expect(t.repository.campaigns.get("campaign-1")?.status).toBe("DRAFT")
    expect(t.activityLog.entries).toEqual([])
  })

  it("checks the permission before the module gate", async () => {
    const t = setup()
    t.permissions.setAllow(false)
    t.modules.setState("crm", "locked")

    const result = await t.service.create(ACTOR, ORG, createInput)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
  })

  it("checks the right permission key with the org as resource", async () => {
    const t = setup()
    await t.service.create(ACTOR, ORG, createInput)
    expect(t.permissions.checks[0]).toEqual({
      key: "create:campaign",
      orgId: ORG,
      resourceId: ORG,
    })
  })

  /* ---------------------------------------------------------- module gate */

  it.each([
    [
      "create",
      (t: ReturnType<typeof setup>) =>
        t.service.create(ACTOR, ORG, createInput),
    ],
    [
      "update",
      (t: ReturnType<typeof setup>) =>
        t.service.update(ACTOR, ORG, "campaign-1", { name: "New" }),
    ],
    [
      "delete",
      (t: ReturnType<typeof setup>) => t.service.delete(ACTOR, ORG, "campaign-1"),
    ],
    [
      "activate",
      (t: ReturnType<typeof setup>) =>
        t.service.activate(ACTOR, ORG, "campaign-1"),
    ],
    [
      "complete",
      (t: ReturnType<typeof setup>) =>
        t.service.complete(ACTOR, ORG, "campaign-1"),
    ],
    [
      "cancel",
      (t: ReturnType<typeof setup>) =>
        t.service.cancel(ACTOR, ORG, "campaign-1"),
    ],
    [
      "restore",
      (t: ReturnType<typeof setup>) =>
        t.service.restore(ACTOR, ORG, "campaign-1"),
    ],
    [
      "addRecipient",
      (t: ReturnType<typeof setup>) =>
        t.service.addRecipient(ACTOR, ORG, "campaign-1", {
          leadId: "lead-1",
        }),
    ],
    [
      "removeRecipient",
      (t: ReturnType<typeof setup>) =>
        t.service.removeRecipient(ACTOR, ORG, "campaign-1", "recipient-1"),
    ],
  ] as const)("rejects %s writes while crm is disabled", async (_name, run) => {
    const t = setup()
    t.modules.setState("crm", "locked")

    const result = await run(t)

    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_MODULE_DISABLED,
    })
    expect(t.activityLog.entries).toEqual([])
  })

  it.each([
    [
      "get",
      (t: ReturnType<typeof setup>) => t.service.get(ACTOR, ORG, "campaign-1"),
    ],
    [
      "list",
      (t: ReturnType<typeof setup>) =>
        t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined }),
    ],
    [
      "listOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listOptions(ACTOR, ORG, { limit: 20, search: undefined }),
    ],
    [
      "getReport",
      (t: ReturnType<typeof setup>) =>
        t.service.getReport(ACTOR, ORG, "campaign-1"),
    ],
    [
      "listRecipients",
      (t: ReturnType<typeof setup>) =>
        t.service.listRecipients(ACTOR, ORG, "campaign-1", {
          page: 1,
          pageSize: 20,
        }),
    ],
  ] as const)("still allows %s reads while crm is disabled", async (_name, run) => {
    const t = setup()
    t.modules.setState("crm", "locked")

    const result = await run(t)

    expect(result.success).toBe(true)
  })

  it("retains data while disabled and restores writes on re-enable", async () => {
    const t = setup()
    t.modules.setState("crm", "locked")
    expect(
      await t.service.create(ACTOR, ORG, createInput)
    ).toMatchObject({ success: false })

    t.modules.setState("crm", "enabled")
    const created = await t.service.create(ACTOR, ORG, {
      ...createInput,
      name: "After re-enable",
    })
    expect(created.success).toBe(true)
    expect(t.repository.campaigns.size).toBe(2)
  })

  /* --------------------------------------------------------------- create */

  it("creates a campaign as DRAFT with zero counts and audits it (CAM-R1, CAM-R5)", async () => {
    const t = setup([])

    const result = await t.service.create(ACTOR, ORG, {
      ...createInput,
      costMinor: "5000",
      currencyCode: "USD",
      startDate: "2026-02-01",
      endDate: "2026-03-01",
    })

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      name: "Spring launch",
      channel: "EMAIL",
      status: "DRAFT",
      costMinor: "5000",
      currencyCode: "USD",
      startDate: "2026-02-01",
      endDate: "2026-03-01",
      recipientCount: 0,
      attributedLeadCount: 0,
    })
    expect(t.activityLog.entries).toEqual([
      {
        orgId: ORG,
        actorId: ACTOR,
        action: "campaign.created",
        resourceId: result.data.id,
        metadata: undefined,
      },
    ])
    // CAM-AC1: creation touches no Party record — no enrolment, no Party call.
    expect(t.party.assertCalls).toEqual([])
    expect(t.party.displayNameCalls).toEqual([])
  })

  it("creates a campaign with no cost and no currency (CAM-R8)", async () => {
    const t = setup([])
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.costMinor).toBeNull()
    expect(result.data.currencyCode).toBeNull()
  })

  it("consumes one quota unit for the new campaign, inside the create", async () => {
    const calls: { orgId: string; documentId: string }[] = []
    const t = setup([], {
      consume: async (_tx, i) => {
        calls.push(i)
        return { ok: true as const }
      },
    })
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(calls).toEqual([{ orgId: ORG, documentId: result.data.id }])
  })

  it("refuses with CRM_CAMPAIGN_LIMIT_REACHED when the quota is used up", async () => {
    const t = setup([], {
      consume: async () => ({ ok: false as const, limit: 0, used: 0 }),
    })
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe(
        CampaignErrorCode.CRM_CAMPAIGN_LIMIT_REACHED
      )
    }
  })

  it.each([
    ["cost without currency", { costMinor: "5000" }],
    ["currency without cost", { currencyCode: "USD" }],
  ])("rejects %s with CRM_CAMPAIGN_COST_INVALID (CAM-R8)", async (_n, patch) => {
    const t = setup([])
    const result = await t.service.create(ACTOR, ORG, {
      ...createInput,
      ...patch,
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_COST_INVALID,
    })
    expect(t.repository.campaigns.size).toBe(0)
    expect(t.activityLog.entries).toEqual([])
  })

  /* ------------------------------------------------------------------ get */

  it("returns 404 for another organization's campaign (CAM-R1)", async () => {
    const t = setup([
      makeCampaignRow({ id: "campaign-9", orgId: "org-2" }),
    ])
    const result = await t.service.get(ACTOR, ORG, "campaign-9")
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  it("returns 404 for a missing campaign", async () => {
    const t = setup([])
    const result = await t.service.get(ACTOR, ORG, "campaign-9")
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  /* ----------------------------------------------------------------- list */

  it("lists org-scoped campaigns with filters, search and pagination", async () => {
    const t = setup([
      makeCampaignRow({ id: "campaign-a", name: "Alpha launch", status: "ACTIVE", channel: "EMAIL" }),
      makeCampaignRow({ id: "campaign-b", name: "Beta event", status: "DRAFT", channel: "EVENT" }),
      makeCampaignRow({ id: "campaign-c", name: "Alpha social", status: "ACTIVE", channel: "SOCIAL_MEDIA" }),
      makeCampaignRow({ id: "campaign-d", orgId: "org-2", name: "Other org" }),
    ])

    const all = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined })
    expect(all.success).toBe(true)
    if (!all.success) return
    expect(all.data.total).toBe(3)
    // Same createdAt for every seed row: the fake sorts by id descending.
    expect(all.data.items.map((i) => i.id)).toEqual([
      "campaign-c",
      "campaign-b",
      "campaign-a",
    ])

    const active = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      status: "ACTIVE",
      search: undefined,
    })
    expect(active.success && active.data.total).toBe(2)

    const events = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      channel: "EVENT",
      search: undefined,
    })
    expect(events.success && events.data.items.map((i) => i.id)).toEqual([
      "campaign-b",
    ])

    const searched = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: "alpha",
    })
    expect(searched.success && searched.data.total).toBe(2)

    const page2 = await t.service.list(ACTOR, ORG, { page: 2, pageSize: 2, search: undefined })
    expect(page2.success && page2.data.items.map((i) => i.id)).toEqual([
      "campaign-a",
    ])
    expect(page2.success && page2.data.page).toBe(2)
  })

  /* ----------------------------------------------------------- listOptions */

  it("returns cursor-paginated options sorted by name", async () => {
    // Cursor ids must be UUIDs: CampaignOptionCursorSchema validates them.
    const t = setup([
      makeCampaignRow({ id: "22222222-2222-4222-8222-222222222222", name: "Beta" }),
      makeCampaignRow({ id: "11111111-1111-4111-8111-111111111111", name: "Alpha" }),
      makeCampaignRow({ id: "33333333-3333-4333-8333-333333333333", name: "Gamma" }),
    ])

    const first = await t.service.listOptions(ACTOR, ORG, { limit: 2, search: undefined })
    expect(first.success).toBe(true)
    if (!first.success) return
    expect(first.data.items).toEqual([
      { id: "11111111-1111-4111-8111-111111111111", name: "Alpha" },
      { id: "22222222-2222-4222-8222-222222222222", name: "Beta" },
    ])
    expect(first.data.nextCursor).not.toBeNull()

    const second = await t.service.listOptions(ACTOR, ORG, {
      limit: 2,
      cursor: first.data.nextCursor ?? undefined,
      search: undefined,
    })
    expect(second.success && second.data.items).toEqual([
      { id: "33333333-3333-4333-8333-333333333333", name: "Gamma" },
    ])
    expect(second.success && second.data.nextCursor).toBeNull()

    const searched = await t.service.listOptions(ACTOR, ORG, {
      limit: 20,
      search: "amm",
    })
    expect(searched.success && searched.data.items).toEqual([
      { id: "33333333-3333-4333-8333-333333333333", name: "Gamma" },
    ])
  })

  /* --------------------------------------------------------------- update */

  it("updates fields, clears cost with currency, and audits changed field names", async () => {
    const t = setup([
      makeCampaignRow({
        costMinor: 5000,
        currencyCode: "USD",
      }),
    ])

    const result = await t.service.update(
      ACTOR,
      ORG,
      "campaign-1",
      { name: "Renamed", costMinor: null, currencyCode: null },
      { name: "Renamed", costMinor: null, currencyCode: null }
    )

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      name: "Renamed",
      costMinor: null,
      currencyCode: null,
    })
    expect(t.activityLog.entries).toEqual([
      {
        orgId: ORG,
        actorId: ACTOR,
        action: "campaign.updated",
        resourceId: "campaign-1",
        metadata: { changedFields: ["name", "costMinor", "currencyCode"] },
      },
    ])
  })

  it("rejects a status field in the patch (CAM-R5)", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "campaign-1",
      { name: "New" },
      { name: "New", status: "ACTIVE" }
    )
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_INVALID_TRANSITION,
    })
    expect(t.repository.campaigns.get("campaign-1")?.status).toBe("DRAFT")
    expect(t.activityLog.entries).toEqual([])
  })

  it("rejects clearing only the cost while a currency stays (CAM-R8, merged values)", async () => {
    const t = setup([
      makeCampaignRow({ costMinor: 5000, currencyCode: "USD" }),
    ])
    const result = await t.service.update(ACTOR, ORG, "campaign-1", {
      costMinor: null,
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_COST_INVALID,
    })
    expect(t.repository.campaigns.get("campaign-1")?.costMinor).toBe(5000)
  })

  it("rejects setting only the cost on a campaign with no currency (CAM-R8)", async () => {
    const t = setup()
    const result = await t.service.update(ACTOR, ORG, "campaign-1", {
      costMinor: "100",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_COST_INVALID,
    })
  })

  it("returns 404 when updating a missing campaign", async () => {
    const t = setup([])
    const result = await t.service.update(ACTOR, ORG, "campaign-9", {
      name: "New",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  /* --------------------------------------------------------------- delete */

  it("soft-deletes: get then returns 404 and lists exclude it, recipients retained (CAM-R6)", async () => {
    const t = setup()
    const deleted = await t.service.delete(ACTOR, ORG, "campaign-1")
    expect(deleted).toMatchObject({ success: true, data: { id: "campaign-1" } })
    expect(t.repository.campaigns.get("campaign-1")?.deletedAt).toBe(
      CAMPAIGN_TEST_NOW
    )
    expect(await t.service.get(ACTOR, ORG, "campaign-1")).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
    const list = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined })
    expect(list.success && list.data.total).toBe(0)
    expect(t.activityLog.entries).toEqual([
      {
        orgId: ORG,
        actorId: ACTOR,
        action: "campaign.deleted",
        resourceId: "campaign-1",
        metadata: { from: "DRAFT" },
      },
    ])
  })

  it("returns 404 when deleting a missing campaign", async () => {
    const t = setup([])
    const result = await t.service.delete(ACTOR, ORG, "campaign-9")
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  /* -------------------------------------------------------------- restore */

  it("restores a soft-deleted campaign with its exact prior state (CAM-R6)", async () => {
    const t = setup([
      makeCampaignRow({ status: "ACTIVE", costMinor: 700, currencyCode: "EUR" }),
    ])
    await t.service.delete(ACTOR, ORG, "campaign-1")
    const restored = await t.service.restore(ACTOR, ORG, "campaign-1")
    expect(restored.success).toBe(true)
    if (!restored.success) return
    expect(restored.data).toMatchObject({
      status: "ACTIVE",
      costMinor: "700",
      currencyCode: "EUR",
      deletedAt: null,
    })
    expect(await t.service.get(ACTOR, ORG, "campaign-1")).toMatchObject({
      success: true,
    })
  })

  it("returns 404 when restoring a campaign that is not deleted", async () => {
    const t = setup()
    const result = await t.service.restore(ACTOR, ORG, "campaign-1")
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  /* ------------------------------------------------------------ transitions */

  it.each([
    ["DRAFT", "activate", "ACTIVE", "campaign.activated"],
    ["ACTIVE", "complete", "COMPLETED", "campaign.completed"],
    ["DRAFT", "cancel", "CANCELLED", "campaign.cancelled"],
    ["ACTIVE", "cancel", "CANCELLED", "campaign.cancelled"],
  ] as const)(
    "allows %s → %s via %s and audits from/to (CAM-R5)",
    async (from, method, to, event) => {
      const t = setup([makeCampaignRow({ status: from })])
      const result = await t.service[method](ACTOR, ORG, "campaign-1")
      expect(result.success).toBe(true)
      if (!result.success) return
      expect(result.data.status).toBe(to)
      expect(t.activityLog.entries).toEqual([
        {
          orgId: ORG,
          actorId: ACTOR,
          action: event,
          resourceId: "campaign-1",
          metadata: { from, to },
        },
      ])
    }
  )

  it.each([
    ["DRAFT", "complete"],
    ["ACTIVE", "activate"],
    ["COMPLETED", "activate"],
    ["COMPLETED", "complete"],
    ["COMPLETED", "cancel"],
    ["CANCELLED", "activate"],
    ["CANCELLED", "complete"],
    ["CANCELLED", "cancel"],
  ] as const)(
    "rejects %s → %s with CRM_INVALID_TRANSITION (CAM-R5)",
    async (from, method) => {
      const t = setup([makeCampaignRow({ status: from })])
      const result = await t.service[method](ACTOR, ORG, "campaign-1")
      expect(result).toMatchObject({
        success: false,
        error: CampaignErrorCode.CRM_INVALID_TRANSITION,
      })
      expect(t.repository.campaigns.get("campaign-1")?.status).toBe(from)
      expect(t.activityLog.entries).toEqual([])
    }
  )

  it("returns 404 when transitioning a missing campaign", async () => {
    const t = setup([])
    const result = await t.service.activate(ACTOR, ORG, "campaign-9")
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  /* ------------------------------------------------------------ recipients */

  function setupWithRecipients() {
    const repository = createFakeCampaignRepository({
      campaigns: [makeCampaignRow()],
      recipients: [
        makeCampaignRecipientRow({
          id: "recipient-lead",
          leadId: "lead-1",
          partyId: null,
        }),
        makeCampaignRecipientRow({
          id: "recipient-party",
          leadId: null,
          partyId: "party-1",
        }),
      ],
      leads: [
        {
          id: "lead-1",
          orgId: ORG,
          campaignId: null,
          status: "NEW",
          companyName: "Acme Corp",
          contactName: "Ada",
          deletedAt: null,
        },
      ],
    })
    const permissions = new FakePermissionChecker(true)
    const activityLog = new FakeActivityLog()
    const modules = new FakeModuleGate({ crm: "enabled" })
    const party = new FakePartyPort()
    const service = createCampaignService({
      repository,
      permissions,
      activityLog,
      modules,
      party,
    })
    return { service, repository, permissions, activityLog, modules, party }
  }

  it("lists recipients with lead and party display names (CAM-R3)", async () => {
    const t = setupWithRecipients()
    const result = await t.service.listRecipients(ACTOR, ORG, "campaign-1", {
      page: 1,
      pageSize: 20,
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.total).toBe(2)
    expect(result.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "recipient-lead",
          addresseeKind: "lead",
          addresseeName: "Acme Corp",
        }),
        expect.objectContaining({
          id: "recipient-party",
          addresseeKind: "party",
          addresseeName: "Acme Corp",
        }),
      ])
    )
    expect(t.party.displayNameCalls).toEqual([
      { actorId: ACTOR, orgId: ORG, partyId: "party-1" },
    ])
  })

  it("returns 404 when listing recipients of a missing campaign", async () => {
    const t = setup([])
    const result = await t.service.listRecipients(ACTOR, ORG, "campaign-9", {
      page: 1,
      pageSize: 20,
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  it("adds a lead recipient and bumps the count, auditing it (CAM-R3)", async () => {
    const fresh = setup()
    fresh.repository.leads.set("lead-1", {
      id: "lead-1",
      orgId: ORG,
      campaignId: null,
      status: "NEW",
      companyName: null,
      contactName: "Grace",
      deletedAt: null,
    })
    const result = await fresh.service.addRecipient(ACTOR, ORG, "campaign-1", {
      leadId: "lead-1",
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.recipientCount).toBe(1)
    expect(fresh.activityLog.entries).toEqual([
      {
        orgId: ORG,
        actorId: ACTOR,
        action: "campaign.recipient_added",
        resourceId: "campaign-1",
        metadata: expect.objectContaining({ addresseeId: "lead-1" }),
      },
    ])
  })

  it("keeps the enrolled recipient row when the lead changes after enrolment (CAM-R3)", async () => {
    const t = setup()
    t.repository.leads.set("lead-1", {
      id: "lead-1",
      orgId: ORG,
      campaignId: null,
      status: "NEW",
      companyName: null,
      contactName: "Grace",
      deletedAt: null,
    })
    const added = await t.service.addRecipient(ACTOR, ORG, "campaign-1", {
      leadId: "lead-1",
    })
    expect(added.success).toBe(true)

    // CAM-R3: enrolment is a snapshot of the addressee identity. Later
    // changes to the Lead do not rewrite the recipient row — the row still
    // references the same lead. (The display name is a live label resolved
    // at list time, not part of the snapshot, so it is not asserted here.)
    t.repository.leads.set("lead-1", {
      id: "lead-1",
      orgId: ORG,
      campaignId: null,
      status: "NEW",
      companyName: "Renamed Co",
      contactName: "Renamed Person",
      deletedAt: null,
    })
    const listed = await t.service.listRecipients(ACTOR, ORG, "campaign-1", {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.total).toBe(1)
    expect(listed.data.items[0]).toMatchObject({
      leadId: "lead-1",
      partyId: null,
      addresseeKind: "lead",
    })
  })

  it("adds a party recipient only after the Party port confirms an active CUSTOMER (CAM-R3)", async () => {
    const t = setup()
    const result = await t.service.addRecipient(ACTOR, ORG, "campaign-1", {
      partyId: "party-1",
    })
    expect(result.success).toBe(true)
    expect(t.party.assertCalls).toEqual([{ orgId: ORG, partyId: "party-1" }])
  })

  it.each([
    ["neither addressee", {}],
    ["both addressees", { leadId: "lead-1", partyId: "party-1" }],
  ])("rejects %s with CRM_CAMPAIGN_RECIPIENT_REQUIRED (CAM-R3)", async (_n, input) => {
    const t = setup()
    const result = await t.service.addRecipient(
      ACTOR,
      ORG,
      "campaign-1",
      input as { leadId?: string; partyId?: string }
    )
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_REQUIRED,
    })
    expect(t.activityLog.entries).toEqual([])
  })

  it("rejects an unknown lead with CRM_CAMPAIGN_RECIPIENT_INVALID (CAM-R3)", async () => {
    const t = setup()
    const result = await t.service.addRecipient(ACTOR, ORG, "campaign-1", {
      leadId: "lead-missing",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_INVALID,
    })
  })

  it("rejects a party that is not an active CUSTOMER (CAM-R3)", async () => {
    const t = setup()
    t.party.assertResult = { ok: false, reason: "party_not_customer" }
    const result = await t.service.addRecipient(ACTOR, ORG, "campaign-1", {
      partyId: "party-1",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_INVALID,
    })
  })

  it("rejects a duplicate enrolment with CRM_CAMPAIGN_RECIPIENT_DUPLICATE (CAM-R3)", async () => {
    const t = setupWithRecipients()
    const result = await t.service.addRecipient(ACTOR, ORG, "campaign-1", {
      leadId: "lead-1",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_DUPLICATE,
    })
  })

  it("rejects enrolment on a COMPLETED campaign with CRM_CAMPAIGN_FROZEN (CAM-R3)", async () => {
    const t = setup([makeCampaignRow({ status: "COMPLETED" })])
    t.repository.leads.set("lead-1", {
      id: "lead-1",
      orgId: ORG,
      campaignId: null,
      status: "NEW",
      companyName: null,
      contactName: "Grace",
      deletedAt: null,
    })
    const result = await t.service.addRecipient(ACTOR, ORG, "campaign-1", {
      leadId: "lead-1",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_FROZEN,
    })
  })

  it("returns 404 when adding a recipient to a missing campaign", async () => {
    const t = setup([])
    const result = await t.service.addRecipient(ACTOR, ORG, "campaign-9", {
      leadId: "lead-1",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  it("removes a recipient (hard delete) and audits it (CAM-R3)", async () => {
    const t = setupWithRecipients()
    const result = await t.service.removeRecipient(
      ACTOR,
      ORG,
      "campaign-1",
      "recipient-lead"
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.recipientCount).toBe(1)
    expect(t.repository.recipients.has("recipient-lead")).toBe(false)
    expect(t.activityLog.entries).toEqual([
      {
        orgId: ORG,
        actorId: ACTOR,
        action: "campaign.recipient_removed",
        resourceId: "campaign-1",
        metadata: { recipientId: "recipient-lead" },
      },
    ])
  })

  it("returns 404 when removing an unknown recipient", async () => {
    const t = setupWithRecipients()
    const result = await t.service.removeRecipient(
      ACTOR,
      ORG,
      "campaign-1",
      "recipient-missing"
    )
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  it("rejects removal on a CANCELLED campaign with CRM_CAMPAIGN_FROZEN", async () => {
    const repository = createFakeCampaignRepository({
      campaigns: [makeCampaignRow({ status: "CANCELLED" })],
      recipients: [makeCampaignRecipientRow()],
    })
    const service = createCampaignService({
      repository,
      permissions: new FakePermissionChecker(true),
      activityLog: new FakeActivityLog(),
      modules: new FakeModuleGate({ crm: "enabled" }),
      party: new FakePartyPort(),
    })
    const result = await service.removeRecipient(
      ACTOR,
      ORG,
      "campaign-1",
      "recipient-1"
    )
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_FROZEN,
    })
    expect(repository.recipients.has("recipient-1")).toBe(true)
  })

  /* --------------------------------------------------------------- report */

  it("reports sourced/converted leads, won opportunities and revenue by currency (CAM-R9)", async () => {
    const repository = createFakeCampaignRepository({
      campaigns: [
        makeCampaignRow({ costMinor: 10000, currencyCode: "USD" }),
      ],
      recipients: [makeCampaignRecipientRow({ leadId: "lead-9" })],
      leads: [
        {
          id: "lead-1",
          orgId: ORG,
          campaignId: "campaign-1",
          status: "CONVERTED",
          companyName: "Acme",
          contactName: "Ada",
          deletedAt: null,
        },
        {
          id: "lead-2",
          orgId: ORG,
          campaignId: "campaign-1",
          status: "NEW",
          companyName: null,
          contactName: "Bob",
          deletedAt: null,
        },
        {
          id: "lead-3",
          orgId: ORG,
          campaignId: null,
          status: "CONVERTED",
          companyName: null,
          contactName: "Cid",
          deletedAt: null,
        },
        {
          id: "lead-9",
          orgId: ORG,
          campaignId: null,
          status: "NEW",
          companyName: null,
          contactName: "Dee",
          deletedAt: null,
        },
      ],
      opportunities: [
        {
          id: "opp-1",
          orgId: ORG,
          leadId: "lead-1",
          stage: "WON",
          amountMinor: 25000,
          currencyCode: "USD",
          deletedAt: null,
        },
        {
          id: "opp-2",
          orgId: ORG,
          leadId: "lead-1",
          stage: "WON",
          amountMinor: 3000,
          currencyCode: "EUR",
          deletedAt: null,
        },
        {
          id: "opp-3",
          orgId: ORG,
          leadId: "lead-1",
          stage: "OPEN",
          amountMinor: 99999,
          currencyCode: "USD",
          deletedAt: null,
        },
        {
          id: "opp-4",
          orgId: ORG,
          leadId: "lead-3",
          stage: "WON",
          amountMinor: 11111,
          currencyCode: "USD",
          deletedAt: null,
        },
      ],
    })
    const service = createCampaignService({
      repository,
      permissions: new FakePermissionChecker(true),
      activityLog: new FakeActivityLog(),
      modules: new FakeModuleGate({ crm: "enabled" }),
      party: new FakePartyPort(),
    })

    const result = await service.getReport(ACTOR, ORG, "campaign-1")

    expect(result.success).toBe(true)
    if (!result.success) return
    // lead-9 is only a recipient, not an attributed lead: never counted.
    expect(result.data).toMatchObject({
      campaignId: "campaign-1",
      leadsSourced: 2,
      convertedLeads: 1,
      opportunitiesWon: 2,
      costMinor: "10000",
      currencyCode: "USD",
    })
    expect(result.data.revenueByCurrency).toEqual([
      { currencyCode: "EUR", amountMinor: "3000" },
      { currencyCode: "USD", amountMinor: "25000" },
    ])
  })

  it("returns 404 for the report of a missing campaign", async () => {
    const t = setup([])
    const result = await t.service.getReport(ACTOR, ORG, "campaign-9")
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
    })
  })

  it("writes no audit entry for a report read", async () => {
    const t = setup()
    await t.service.getReport(ACTOR, ORG, "campaign-1")
    expect(t.activityLog.entries).toEqual([])
  })
})
