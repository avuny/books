import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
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
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"

function setup(initial: CrmLead[] = [makeLeadRow()]) {
  const repository = createFakeLeadRepository(initial)
  const permissions = new FakePermissionChecker(true)
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate({ crm: "enabled" })
  const party = new FakePartyPort()
  const service = createLeadService({
    repository,
    permissions,
    activityLog,
    modules,
    party,
  })
  return { service, repository, permissions, activityLog, modules, party }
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
      await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined })
    ).toMatchObject({
      success: true,
    })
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

    const all = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined })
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

    const page2 = await t.service.list(ACTOR, ORG, { page: 2, pageSize: 1, search: undefined })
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

    const first = await t.service.listOptions(ACTOR, ORG, { limit: 1, search: undefined })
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
    const list = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined })
    expect(list).toMatchObject({ success: true, data: { total: 0 } })
    expect(t.activityLog.entries).toMatchObject([{ action: "lead.deleted" }])
  })
})
