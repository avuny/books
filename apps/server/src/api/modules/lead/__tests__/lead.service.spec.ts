import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { CampaignErrorCode } from "@avuny/contracts/campaign"
import { LeadErrorCode } from "@avuny/contracts/lead"
import { fail } from "@avuny/utils"
import type { CrmLead } from "@avuny/db"
import { createLeadService } from "../lead.service.js"
import {
  createFakeLeadRepository,
  makeLeadRow,
  FakeActivityLog,
  FakeModuleGate,
  FakePartyPort,
  FakePermissionChecker,
  FakeOpportunityLink,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"

function setup(initial: CrmLead[] = [makeLeadRow()]) {
  const repository = createFakeLeadRepository(initial)
  const permissions = new FakePermissionChecker(true)
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate({ crm: "enabled" })
  const party = new FakePartyPort()
  const opportunities = new FakeOpportunityLink()
  const service = createLeadService({
    repository,
    permissions,
    activityLog,
    modules,
    party,
    opportunities,
  })
  return { service, repository, permissions, activityLog, modules, party, opportunities }
}

const createInput = {
  ownerId: "owner-1",
  contactName: "Grace Hopper",
  companyName: "Navy",
  email: "grace@example.com",
  phone: "+201000000000",
  source: "REFERRAL" as const,
}

describe("lead service", () => {
  /* ---------------------------------------------------------- authorization */

  const requiredCalls = [
    [
      "create",
      (t: ReturnType<typeof setup>) =>
        t.service.create(ACTOR, ORG, createInput),
    ],
    [
      "get",
      (t: ReturnType<typeof setup>) => t.service.get(ACTOR, ORG, "lead-1"),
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
          "lead-1",
          { contactName: "New" },
          { contactName: "New" }
        ),
    ],
    [
      "delete",
      (t: ReturnType<typeof setup>) => t.service.delete(ACTOR, ORG, "lead-1"),
    ],
    [
      "qualify",
      (t: ReturnType<typeof setup>) => t.service.qualify(ACTOR, ORG, "lead-1"),
    ],
    [
      "disqualify",
      (t: ReturnType<typeof setup>) =>
        t.service.disqualify(ACTOR, ORG, "lead-1", { reason: "No fit" }),
    ],
    [
      "convert",
      (t: ReturnType<typeof setup>) => t.service.convert(ACTOR, ORG, "lead-1"),
    ],
    [
      "reopen",
      (t: ReturnType<typeof setup>) => t.service.reopen(ACTOR, ORG, "lead-1"),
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
    expect(t.repository.rows.size).toBe(1)
    expect(t.repository.rows.get("lead-1")?.status).toBe("NEW")
    expect(t.activityLog.entries).toEqual([])
    expect(t.party.createdInputs).toEqual([])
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
      key: "create:lead",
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
        t.service.update(
          ACTOR,
          ORG,
          "lead-1",
          { contactName: "New" },
          { contactName: "New" }
        ),
    ],
    [
      "delete",
      (t: ReturnType<typeof setup>) => t.service.delete(ACTOR, ORG, "lead-1"),
    ],
    [
      "qualify",
      (t: ReturnType<typeof setup>) => t.service.qualify(ACTOR, ORG, "lead-1"),
    ],
    [
      "disqualify",
      (t: ReturnType<typeof setup>) =>
        t.service.disqualify(ACTOR, ORG, "lead-1", { reason: "No fit" }),
    ],
    [
      "convert",
      (t: ReturnType<typeof setup>) => t.service.convert(ACTOR, ORG, "lead-1"),
    ],
    [
      "reopen",
      (t: ReturnType<typeof setup>) => t.service.reopen(ACTOR, ORG, "lead-1"),
    ],
  ] as const)("rejects %s writes while crm is disabled", async (_name, run) => {
    const t = setup()
    t.modules.setState("crm", "locked")

    const result = await run(t)

    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_MODULE_DISABLED,
    })
    expect(t.activityLog.entries).toEqual([])
  })

  it("still allows reads while crm is disabled", async () => {
    const t = setup()
    t.modules.setState("crm", "locked")

    expect(await t.service.get(ACTOR, ORG, "lead-1")).toMatchObject({
      success: true,
    })
    expect(
      await t.service.list(ACTOR, ORG, {
        page: 1,
        pageSize: 20,
        search: undefined,
      })
    ).toMatchObject({
      success: true,
    })
  })

  it("retains data while disabled and restores writes on re-enable (LEAD-AC6)", async () => {
    const t = setup()
    t.modules.setState("crm", "locked")

    expect(
      await t.service.create(ACTOR, ORG, createInput)
    ).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_MODULE_DISABLED,
    })
    expect(t.activityLog.entries).toEqual([])

    // Reads stay open and see the exact prior rows (LP2 decision).
    const before = await t.service.get(ACTOR, ORG, "lead-1")
    expect(before).toMatchObject({
      success: true,
      data: { id: "lead-1", contactName: "Ada Lovelace" },
    })

    // Re-enable restores the exact prior state: same row, writes work.
    t.modules.setState("crm", "enabled")
    const updated = await t.service.update(
      ACTOR,
      ORG,
      "lead-1",
      { contactName: "Ada Byron" },
      { contactName: "Ada Byron" }
    )
    expect(updated).toMatchObject({
      success: true,
      data: { id: "lead-1", contactName: "Ada Byron" },
    })
    expect(await t.service.get(ACTOR, ORG, "lead-1")).toMatchObject({
      success: true,
      data: { id: "lead-1", contactName: "Ada Byron" },
    })
  })

  it("runs create → qualify → convert with Sales disabled and creates no Sales document (LEAD-AC7)", async () => {
    const t = setup([])
    // Sales is locked for the org; the Lead service has no Sales port in
    // its deps at all, so nothing in the flow can consult Sales.
    t.modules.setState("sales", "locked")

    const created = await t.service.create(ACTOR, ORG, createInput)
    expect(created).toMatchObject({ success: true, data: { status: "NEW" } })
    const id = (created as { data: { id: string } }).data.id

    expect(await t.service.qualify(ACTOR, ORG, id)).toMatchObject({
      success: true,
      data: { status: "QUALIFIED" },
    })
    const converted = await t.service.convert(ACTOR, ORG, id)
    expect(converted).toMatchObject({
      success: true,
      data: { status: "CONVERTED", convertedPartyId: "party-1" },
    })
    // Exactly one Party created; the Lead service cannot create a Sales
    // document — it has no Sales port, and no Sales call is recorded
    // anywhere in the deps (only the Party port was touched, once).
    expect(t.party.createdInputs).toHaveLength(1)
  })

  it("audits every transition end to end with actor, org and from/to (LEAD-AC8)", async () => {
    const t = setup([])
    const created = await t.service.create(ACTOR, ORG, createInput)
    const id1 = (created as { data: { id: string } }).data.id
    await t.service.qualify(ACTOR, ORG, id1)
    await t.service.convert(ACTOR, ORG, id1)

    const created2 = await t.service.create(ACTOR, ORG, {
      ...createInput,
      contactName: "Second Lead",
      email: "second@example.com",
    })
    const id2 = (created2 as { data: { id: string } }).data.id
    await t.service.disqualify(ACTOR, ORG, id2, { reason: "No fit" })
    await t.service.reopen(ACTOR, ORG, id2)

    expect(t.activityLog.entries.map((e) => e.action)).toEqual([
      "lead.created",
      "lead.qualified",
      "lead.converted",
      "lead.created",
      "lead.disqualified",
      "lead.reopened",
    ])
    for (const entry of t.activityLog.entries) {
      expect(entry).toMatchObject({ orgId: ORG, actorId: ACTOR })
      expect([id1, id2]).toContain(entry.resourceId)
    }
    expect(t.activityLog.entries.at(1)?.metadata).toEqual({
      from: "NEW",
      to: "QUALIFIED",
    })
    expect(t.activityLog.entries.at(2)?.metadata).toEqual({
      from: "QUALIFIED",
      to: "CONVERTED",
      convertedPartyId: "party-1",
    })
    expect(t.activityLog.entries.at(4)?.metadata).toEqual({
      from: "NEW",
      to: "DISQUALIFIED",
    })
    expect(t.activityLog.entries.at(5)?.metadata).toEqual({
      from: "DISQUALIFIED",
      to: "NEW",
    })
    const blob = JSON.stringify(t.activityLog.entries.map((e) => e.metadata))
    expect(blob).not.toContain("Grace Hopper")
    expect(blob).not.toContain("grace@example.com")
    expect(blob).not.toContain("Second Lead")
    expect(blob).not.toContain("No fit")
  })

  /* ---------------------------------------------------------- create */

  it("creates a lead as NEW without creating a Party (LEAD-R2)", async () => {
    const t = setup([])

    const result = await t.service.create(ACTOR, ORG, createInput)

    expect(result).toMatchObject({
      success: true,
      data: {
        contactName: "Grace Hopper",
        status: "NEW",
        convertedPartyId: null,
      },
    })
    expect(t.party.createdInputs).toEqual([])
    expect(t.activityLog.entries).toMatchObject([
      { action: "lead.created", orgId: ORG, actorId: ACTOR },
    ])
  })

  it("creates a lead with only the required fields", async () => {
    const t = setup([])
    const result = await t.service.create(ACTOR, ORG, {
      ownerId: "owner-1",
      contactName: "Solo Prospect",
    })
    expect(result).toMatchObject({
      success: true,
      data: {
        contactName: "Solo Prospect",
        companyName: null,
        email: null,
        phone: null,
        source: null,
        status: "NEW",
      },
    })
  })

  /* --------------------------------------- campaign attribution (CAM-R2) */

  it("attributes a lead to a DRAFT campaign at creation (CAM-R2)", async () => {
    const t = setup([])
    const campaigns = {
      async findAttributableCampaign() {
        return { id: "campaign-1", status: "DRAFT" }
      },
    }
    const service = createLeadService({
      repository: t.repository,
      permissions: t.permissions,
      activityLog: t.activityLog,
      modules: t.modules,
      party: t.party,
      opportunities: t.opportunities,
      campaigns,
    })
    const result = await service.create(ACTOR, ORG, {
      ...createInput,
      campaignId: "campaign-1",
    })
    expect(result).toMatchObject({
      success: true,
      data: { campaignId: "campaign-1" },
    })
    expect(t.repository.rows.get(result.success ? result.data.id : "")?.campaignId).toBe(
      "campaign-1"
    )
  })

  it("attributes a lead to an ACTIVE campaign at creation (CAM-R2)", async () => {
    const t = setup([])
    const service = createLeadService({
      repository: t.repository,
      permissions: t.permissions,
      activityLog: t.activityLog,
      modules: t.modules,
      party: t.party,
      opportunities: t.opportunities,
      campaigns: {
        async findAttributableCampaign() {
          return { id: "campaign-1", status: "ACTIVE" }
        },
      },
    })
    const result = await service.create(ACTOR, ORG, {
      ...createInput,
      campaignId: "campaign-1",
    })
    expect(result).toMatchObject({
      success: true,
      data: { campaignId: "campaign-1" },
    })
  })

  it("leaves a lead unattributed when no campaign is supplied (CAM-R2)", async () => {
    const t = setup([])
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(result).toMatchObject({
      success: true,
      data: { campaignId: null },
    })
  })

  it("rejects attribution to a COMPLETED campaign (CAM-R2)", async () => {
    const t = setup([])
    const service = createLeadService({
      repository: t.repository,
      permissions: t.permissions,
      activityLog: t.activityLog,
      modules: t.modules,
      party: t.party,
      opportunities: t.opportunities,
      campaigns: {
        async findAttributableCampaign() {
          return { id: "campaign-1", status: "COMPLETED" }
        },
      },
    })
    const result = await service.create(ACTOR, ORG, {
      ...createInput,
      campaignId: "campaign-1",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE,
    })
    expect(t.repository.rows.size).toBe(0)
    expect(t.activityLog.entries).toEqual([])
  })

  it("rejects attribution to an unknown campaign (CAM-R2)", async () => {
    const t = setup([])
    const service = createLeadService({
      repository: t.repository,
      permissions: t.permissions,
      activityLog: t.activityLog,
      modules: t.modules,
      party: t.party,
      opportunities: t.opportunities,
      campaigns: {
        async findAttributableCampaign() {
          return null
        },
      },
    })
    const result = await service.create(ACTOR, ORG, {
      ...createInput,
      campaignId: "campaign-1",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE,
    })
  })

  it("fails closed when the campaign port is absent and a campaign is supplied (CAM-R2)", async () => {
    const t = setup([])
    const result = await t.service.create(ACTOR, ORG, {
      ...createInput,
      campaignId: "campaign-1",
    })
    expect(result).toMatchObject({
      success: false,
      error: CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE,
    })
    expect(t.repository.rows.size).toBe(0)
  })

  it("rejects a campaign_id field in the patch (CAM-R2)", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "lead-1",
      { contactName: "Ada Byron" },
      { contactName: "Ada Byron", campaign_id: "campaign-1" }
    )
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_INVALID_TRANSITION,
    })
    expect(t.repository.rows.get("lead-1")?.campaignId).toBeNull()
    expect(t.activityLog.entries).toEqual([])
  })

  /* ---------------------------------------------------------- get / list */

  it("returns 404 for another organization's lead (LEAD-R1)", async () => {
    const t = setup()
    const result = await t.service.get(ACTOR, "org-2", "lead-1")
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_LEAD_NOT_FOUND,
    })
  })

  it("lists org-scoped leads with filters, search and pagination", async () => {
    const t = setup([
      makeLeadRow({ id: "lead-1", status: "NEW", source: "WEBSITE" }),
      makeLeadRow({
        id: "lead-2",
        contactName: "Bob",
        companyName: null,
        email: null,
        phone: null,
        status: "QUALIFIED",
        source: "REFERRAL",
        ownerId: "owner-2",
      }),
      makeLeadRow({ id: "lead-3", orgId: "org-2" }),
      makeLeadRow({
        id: "lead-4",
        deletedAt: new Date("2026-01-02T00:00:00Z"),
      }),
    ])

    const all = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: undefined,
    })
    expect(all).toMatchObject({ success: true, data: { total: 2 } })

    const qualified = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      status: "QUALIFIED",
      search: undefined,
    })
    expect(qualified).toMatchObject({
      success: true,
      data: { total: 1, items: [{ id: "lead-2" }] },
    })

    const byOwner = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      ownerId: "owner-2",
      search: undefined,
    })
    expect(byOwner).toMatchObject({ success: true, data: { total: 1 } })

    const searched = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: "bob",
    })
    expect(searched).toMatchObject({ success: true, data: { total: 1 } })

    const page2 = await t.service.list(ACTOR, ORG, {
      page: 2,
      pageSize: 1,
      search: undefined,
    })
    expect(page2).toMatchObject({
      success: true,
      data: { total: 2, items: [{ id: "lead-1" }] },
    })
  })

  it("returns cursor-paginated options named company ?? contact", async () => {
    // Cursor ids must be UUIDs: LeadOptionCursorSchema validates them.
    const t = setup([
      makeLeadRow({
        id: "11111111-1111-4111-8111-111111111111",
        companyName: "Acme Corp",
        contactName: "Ada",
      }),
      makeLeadRow({
        id: "22222222-2222-4222-8222-222222222222",
        companyName: null,
        contactName: "Bob",
      }),
    ])

    const first = await t.service.listOptions(ACTOR, ORG, {
      limit: 1,
      search: undefined,
    })
    expect(first).toMatchObject({
      success: true,
      data: {
        items: [
          { id: "11111111-1111-4111-8111-111111111111", name: "Acme Corp" },
        ],
      },
    })
    const cursor = first.success ? first.data.nextCursor : null
    expect(cursor).not.toBeNull()

    const second = await t.service.listOptions(ACTOR, ORG, {
      limit: 1,
      search: undefined,
      cursor: cursor ?? undefined,
    })
    expect(second).toMatchObject({
      success: true,
      data: {
        items: [{ id: "22222222-2222-4222-8222-222222222222", name: "Bob" }],
        nextCursor: null,
      },
    })
  })

  /* ---------------------------------------------------------- update */

  it("updates fields, clears with null, and audits changed field names", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "lead-1",
      { contactName: "Ada Byron", email: null },
      { contactName: "Ada Byron", email: null }
    )
    expect(result).toMatchObject({
      success: true,
      data: { contactName: "Ada Byron", email: null },
    })
    expect(t.activityLog.entries).toMatchObject([
      {
        action: "lead.updated",
        metadata: { changedFields: ["contactName", "email"] },
      },
    ])
  })

  it("rejects a status field in the patch (LEAD-R7)", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "lead-1",
      { contactName: "Ada Byron" },
      { contactName: "Ada Byron", status: "QUALIFIED" }
    )
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_INVALID_TRANSITION,
    })
    expect(t.repository.rows.get("lead-1")?.status).toBe("NEW")
    expect(t.activityLog.entries).toEqual([])
  })

  it("returns 404 when updating a missing lead", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "missing",
      { contactName: "X" },
      { contactName: "X" }
    )
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_LEAD_NOT_FOUND,
    })
  })

  /* ---------------------------------------------------------- delete */

  it("soft-deletes: get then returns 404 and lists exclude it", async () => {
    const t = setup()
    const result = await t.service.delete(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({ success: true, data: { id: "lead-1" } })
    expect(t.repository.rows.get("lead-1")?.deletedAt).not.toBeNull()
    expect(await t.service.get(ACTOR, ORG, "lead-1")).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_LEAD_NOT_FOUND,
    })
    const list = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: undefined,
    })
    expect(list).toMatchObject({ success: true, data: { total: 0 } })
    expect(t.activityLog.entries).toMatchObject([{ action: "lead.deleted" }])
  })

  it("refuses to delete a lead that has opportunities (SPEC §5.3, DEAL-P2-01)", async () => {
    const t = setup()
    t.repository.countOpportunities = async () => 2
    const result = await t.service.delete(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_INVALID_TRANSITION,
    })
    expect(t.repository.rows.get("lead-1")?.deletedAt).toBeNull()
  })

  /* ---------------------------------------------------------- qualify */

  it("qualifies a NEW lead with a contact channel (LEAD-R4)", async () => {
    const t = setup()
    const result = await t.service.qualify(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: true,
      data: { status: "QUALIFIED" },
    })
    expect(t.activityLog.entries).toMatchObject([
      { action: "lead.qualified", metadata: { from: "NEW", to: "QUALIFIED" } },
    ])
  })

  it("qualifies a CONTACTED lead", async () => {
    const t = setup([makeLeadRow({ status: "CONTACTED" })])
    const result = await t.service.qualify(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: true,
      data: { status: "QUALIFIED" },
    })
    expect(t.activityLog.entries).toMatchObject([
      { action: "lead.qualified", metadata: { from: "CONTACTED" } },
    ])
  })

  it.each([
    ["no email or phone", { email: null, phone: null }],
    ["no contact name", { contactName: "   " }],
  ])("rejects qualify %s (LEAD-R4)", async (_name, overrides) => {
    const t = setup([makeLeadRow(overrides)])
    const result = await t.service.qualify(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_INVALID_TRANSITION,
    })
    expect(t.repository.rows.get("lead-1")?.status).toBe("NEW")
    expect(t.activityLog.entries).toEqual([])
  })

  it.each(["DISQUALIFIED", "QUALIFIED", "CONVERTED"] as const)(
    "rejects qualify from %s",
    async (status) => {
      const t = setup([makeLeadRow({ status })])
      const result = await t.service.qualify(ACTOR, ORG, "lead-1")
      expect(result).toMatchObject({
        success: false,
        error: LeadErrorCode.CRM_INVALID_TRANSITION,
      })
    }
  )

  /* ---------------------------------------------------------- disqualify */

  it("disqualifies with a reason and stores it (LEAD-R6)", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    const result = await t.service.disqualify(ACTOR, ORG, "lead-1", {
      reason: "Not a fit",
    })
    expect(result).toMatchObject({
      success: true,
      data: { status: "DISQUALIFIED", disqualifiedReason: "Not a fit" },
    })
    expect(t.activityLog.entries).toMatchObject([
      {
        action: "lead.disqualified",
        metadata: { from: "QUALIFIED", to: "DISQUALIFIED" },
      },
    ])
  })

  it.each(["", "   "])(
    "rejects disqualify with a blank reason (LEAD-R6)",
    async (reason) => {
      const t = setup()
      const result = await t.service.disqualify(ACTOR, ORG, "lead-1", {
        reason,
      })
      expect(result).toMatchObject({
        success: false,
        error: LeadErrorCode.CRM_DISQUALIFY_REASON_REQUIRED,
      })
      expect(t.repository.rows.get("lead-1")?.status).toBe("NEW")
    }
  )

  it.each(["CONVERTED", "DISQUALIFIED"] as const)(
    "rejects disqualify from %s",
    async (status) => {
      const t = setup([makeLeadRow({ status })])
      const result = await t.service.disqualify(ACTOR, ORG, "lead-1", {
        reason: "No fit",
      })
      expect(result).toMatchObject({
        success: false,
        error: LeadErrorCode.CRM_INVALID_TRANSITION,
      })
    }
  )

  /* ---------------------------------------------------------- convert */

  it("converts a QUALIFIED lead: one Party, role verified, lead CONVERTED (LEAD-R5)", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    const result = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: true,
      data: { status: "CONVERTED", convertedPartyId: "party-1" },
    })
    expect(t.party.createdInputs).toHaveLength(1)
    expect(t.party.createdInputs[0]).toMatchObject({
      actorId: ACTOR,
      orgId: ORG,
      input: {
        roles: ["CUSTOMER"],
        partyType: "ORGANIZATION",
        displayName: "Acme Corp",
        emails: [{ email: "ada@example.com", isPrimary: true }],
        phones: [{ phone: "+201234567890", isPrimary: true }],
      },
    })
    expect(t.party.assertCalls).toEqual([{ orgId: ORG, partyId: "party-1" }])
    expect(t.activityLog.entries).toMatchObject([
      {
        action: "lead.converted",
        metadata: {
          from: "QUALIFIED",
          to: "CONVERTED",
          convertedPartyId: "party-1",
        },
      },
    ])
  })

  it("links the converted party to the lead's open deals at conversion (DEAL-P2-01, SPEC §2.3)", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    const result = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({ success: true })
    expect(t.opportunities.calls).toEqual([
      { orgId: ORG, leadId: "lead-1", partyId: "party-1" },
    ])
  })

  it("creates a PERSON party when the lead has no company", async () => {
    const t = setup([
      makeLeadRow({ status: "QUALIFIED", companyName: null, email: null }),
    ])
    const result = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({ success: true })
    expect(t.party.createdInputs[0]?.input).toMatchObject({
      partyType: "PERSON",
      displayName: "Ada Lovelace",
      emails: [],
    })
  })

  it.each(["NEW", "CONTACTED", "DISQUALIFIED"] as const)(
    "rejects convert from %s (LEAD-R5)",
    async (status) => {
      const t = setup([makeLeadRow({ status })])
      const result = await t.service.convert(ACTOR, ORG, "lead-1")
      expect(result).toMatchObject({
        success: false,
        error: LeadErrorCode.CRM_CONVERSION_REQUIRES_QUALIFIED,
      })
      expect(t.party.createdInputs).toEqual([])
    }
  )

  it("rejects a second convert and creates no second Party", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    expect(await t.service.convert(ACTOR, ORG, "lead-1")).toMatchObject({
      success: true,
    })
    const second = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(second).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_LEAD_ALREADY_CONVERTED,
    })
    expect(t.party.createdInputs).toHaveLength(1)
  })

  it("leaves the lead QUALIFIED when Party creation fails", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    t.party.createResult = fail({
      error: "PARTY_EMAIL_ALREADY_EXISTS",
      msg: "duplicate",
    })
    const result = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_INVALID_TRANSITION,
    })
    expect(t.repository.rows.get("lead-1")?.status).toBe("QUALIFIED")
    expect(t.repository.rows.get("lead-1")?.convertedPartyId).toBeNull()
    expect(t.activityLog.entries).toEqual([])
  })

  it("surfaces the Party permission denial when the actor lacks create:customer", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    t.party.createResult = fail({
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      msg: "denied",
    })
    const result = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
    expect(t.repository.rows.get("lead-1")?.status).toBe("QUALIFIED")
  })

  it("maps an inactive Party role to CRM_PARTY_ROLE_NOT_ACTIVE and keeps the lead QUALIFIED", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    t.party.assertResult = { ok: false, reason: "party_inactive" }
    const result = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_PARTY_ROLE_NOT_ACTIVE,
    })
    expect(t.repository.rows.get("lead-1")?.status).toBe("QUALIFIED")
    expect(t.activityLog.entries).toEqual([])
  })

  it("maps a missing Party to CRM_PARTY_NOT_FOUND", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    t.party.assertResult = { ok: false, reason: "party_not_found" }
    const result = await t.service.convert(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: false,
      error: LeadErrorCode.CRM_PARTY_NOT_FOUND,
    })
  })

  /* ---------------------------------------------------------- reopen */

  it("reopens a DISQUALIFIED lead to NEW and clears the reason", async () => {
    const t = setup([
      makeLeadRow({ status: "DISQUALIFIED", disqualifiedReason: "No fit" }),
    ])
    const result = await t.service.reopen(ACTOR, ORG, "lead-1")
    expect(result).toMatchObject({
      success: true,
      data: { status: "NEW", disqualifiedReason: null },
    })
    expect(t.activityLog.entries).toMatchObject([
      {
        action: "lead.reopened",
        metadata: { from: "DISQUALIFIED", to: "NEW" },
      },
    ])
  })

  it.each(["NEW", "CONTACTED", "QUALIFIED", "CONVERTED"] as const)(
    "rejects reopen from %s",
    async (status) => {
      const t = setup([makeLeadRow({ status })])
      const result = await t.service.reopen(ACTOR, ORG, "lead-1")
      expect(result).toMatchObject({
        success: false,
        error: LeadErrorCode.CRM_INVALID_TRANSITION,
      })
    }
  )

  /* ---------------------------------------------------------- conversion report (LP4-01) */

  it("reports the conversion rate by source from live lead counts (LP4-01)", async () => {
    const t = setup([
      makeLeadRow({ id: "lead-1", status: "CONVERTED", source: "WEBSITE" }),
      makeLeadRow({ id: "lead-2", status: "CONVERTED", source: "WEBSITE" }),
      makeLeadRow({ id: "lead-3", status: "DISQUALIFIED", source: "WEBSITE" }),
      makeLeadRow({ id: "lead-4", status: "CONVERTED", source: "REFERRAL" }),
      makeLeadRow({ id: "lead-5", status: "DISQUALIFIED", source: "REFERRAL" }),
      makeLeadRow({ id: "lead-6", status: "NEW", source: "WEBSITE" }),
      makeLeadRow({
        id: "lead-7",
        orgId: "org-2",
        status: "CONVERTED",
        source: "WEBSITE",
      }),
      makeLeadRow({
        id: "lead-8",
        status: "CONVERTED",
        source: "WEBSITE",
        deletedAt: new Date("2026-01-02T00:00:00Z"),
      }),
    ])

    const report = await t.service.conversionReport(ACTOR, ORG, {})

    expect(report).toMatchObject({
      success: true,
      data: {
        from: null,
        to: null,
        total: { converted: 3, disqualified: 2, rate: 0.6 },
        bySource: [
          { source: "REFERRAL", converted: 1, disqualified: 1, rate: 0.5 },
          {
            source: "WEBSITE",
            converted: 2,
            disqualified: 1,
            rate: 2 / 3,
          },
        ],
      },
    })
  })

  it("returns a null rate when nothing reached an outcome (LP4-01)", async () => {
    const t = setup([makeLeadRow({ status: "NEW" })])

    const report = await t.service.conversionReport(ACTOR, ORG, {})

    expect(report).toMatchObject({
      success: true,
      data: {
        total: { converted: 0, disqualified: 0, rate: null },
        bySource: [],
      },
    })
  })

  it("filters the report by period and source (LP4-01)", async () => {
    const t = setup([
      makeLeadRow({
        id: "lead-1",
        status: "CONVERTED",
        source: "WEBSITE",
        createdAt: new Date("2026-01-10T12:00:00Z"),
      }),
      makeLeadRow({
        id: "lead-2",
        status: "DISQUALIFIED",
        source: "WEBSITE",
        createdAt: new Date("2026-02-10T12:00:00Z"),
      }),
      makeLeadRow({
        id: "lead-3",
        status: "CONVERTED",
        source: "REFERRAL",
        createdAt: new Date("2026-01-20T12:00:00Z"),
      }),
    ])

    const january = await t.service.conversionReport(ACTOR, ORG, {
      from: "2026-01-01",
      to: "2026-01-31",
    })
    expect(january).toMatchObject({
      success: true,
      data: {
        total: { converted: 2, disqualified: 0, rate: 1 },
        bySource: [
          { source: "REFERRAL", converted: 1, disqualified: 0, rate: 1 },
          { source: "WEBSITE", converted: 1, disqualified: 0, rate: 1 },
        ],
      },
    })

    const websiteOnly = await t.service.conversionReport(ACTOR, ORG, {
      source: "WEBSITE",
    })
    expect(websiteOnly).toMatchObject({
      success: true,
      data: {
        total: { converted: 1, disqualified: 1, rate: 0.5 },
        bySource: [
          { source: "WEBSITE", converted: 1, disqualified: 1, rate: 0.5 },
        ],
      },
    })
  })

  it("groups leads with no source under a null source row (LP4-01)", async () => {
    const t = setup([
      makeLeadRow({ id: "lead-1", status: "CONVERTED", source: null }),
      makeLeadRow({ id: "lead-2", status: "DISQUALIFIED", source: null }),
    ])

    const report = await t.service.conversionReport(ACTOR, ORG, {})

    expect(report).toMatchObject({
      success: true,
      data: {
        total: { converted: 1, disqualified: 1, rate: 0.5 },
        bySource: [{ source: null, converted: 1, disqualified: 1, rate: 0.5 }],
      },
    })
  })

  it("denies the conversion report without list:lead (LP4-01, SPEC §10)", async () => {
    const t = setup()
    t.permissions.setAllow(false)

    const report = await t.service.conversionReport(ACTOR, ORG, {})

    expect(report).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
  })

  /* ---------------------------------------------------------- audit hygiene */

  it("writes audit metadata with ids and field names only, no personal data (LEAD-R10)", async () => {
    const t = setup([makeLeadRow({ status: "QUALIFIED" })])
    await t.service.convert(ACTOR, ORG, "lead-1")
    await t.service.update(
      ACTOR,
      ORG,
      "lead-1",
      { contactName: "Ada Byron" },
      { contactName: "Ada Byron" }
    )
    const blob = JSON.stringify(t.activityLog.entries.map((e) => e.metadata))
    expect(blob).not.toContain("Ada")
    expect(blob).not.toContain("ada@example.com")
    expect(blob).not.toContain("+201234567890")
    expect(blob).not.toContain("Acme Corp")
  })
})
