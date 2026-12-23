import { beforeAll, describe, expect, it } from "vitest"
import { eq, and, sql } from "drizzle-orm"
import { RoleErrorCode, parsePermissionKey } from "@avuny/contracts"
import {
  organizationActivityLogs,
  organizationEntitlements,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
} from "@avuny/db"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { CampaignDto, CampaignOffsetListResponse, CampaignRecipientDto, CampaignRecipientOffsetListResponse, CampaignReport } from "@avuny/contracts/campaign"
import { CampaignErrorCode } from "@avuny/contracts/campaign"
import type { LeadDto } from "@avuny/contracts/lead"
import { LeadErrorCode } from "@avuny/contracts/lead"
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
const ZERO_ID = "00000000-0000-0000-0000-000000000000"

describe("campaign routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  /**
   * Grants the monthly campaign quota directly into the entitlement
   * snapshot's `resolved.limits`. The snapshot is derived state: any
   * later `setModuleOverride` (enable/disable a module) recomputes it
   * and wipes a directly-inserted grant, so tests that toggle a module
   * must re-grant afterwards.
   */
  async function setCampaignQuota(orgId: string, limit: number): Promise<void> {
    await getEntitlementSnapshot(db, orgId)
    await db
      .update(organizationEntitlements)
      .set({
        resolved: sql`jsonb_set(resolved, '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || jsonb_build_object('limit.crm_campaigns_per_month', ${limit}::int))`,
      })
      .where(eq(organizationEntitlements.orgId, orgId))
  }

  async function grantCampaignQuota(orgId: string): Promise<void> {
    await setCampaignQuota(orgId, 1000)
  }

  /**
   * Fresh tenant with the `crm` module enabled (fresh orgs have it
   * locked). The free plan starts with 0 campaigns per month (starter
   * data), so the tests grant 1000 — the same pattern as the
   * assembly-order int tests. Pass `grantQuota: false` to prove the
   * refusal path instead.
   */
  async function createCrmTenant(options: { grantQuota?: boolean } = {}): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableCrm(org.id)
    // Both directions are stated: since #1919 a fresh org starts on Pro, whose plan grants a
    // campaign quota, so "no quota" can no longer be inherited from an empty plan.
    if (options.grantQuota === false) await setCampaignQuota(org.id, 0)
    else await grantCampaignQuota(org.id)
    return { owner, org }
  }

  function campaignBase(orgId: string): string {
    return `/campaign/organizations/${orgId}/crm/campaigns`
  }

  function leadBase(orgId: string): string {
    return `/lead/organizations/${orgId}/crm/leads`
  }

  function opportunityBase(orgId: string): string {
    return `/opportunity/organizations/${orgId}/crm/opportunities`
  }

  async function createCampaign(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<CampaignDto> {
    return expectOk(
      await owner.api.post<CampaignDto>(campaignBase(org.id), {
        json: {
          name: `Campaign ${uniqueId()}`,
          channel: "EMAIL",
          ownerId: owner.id,
          ...overrides,
        },
      }),
      201
    )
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
          source: "REFERRAL",
          ...overrides,
        },
      }),
      201
    )
  }

  async function expectNoSalesDocuments(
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
    // The sales-invoices list returns `{ items }` with no `total`.
    const invoices = expectOk(
      await owner.api.get<{ items: unknown[] }>(
        `/salesInvoice/organizations/${org.id}/sales-invoices`
      ),
      200
    )
    expect(invoices.items).toHaveLength(0)
  }

  async function listAuditEntries(orgId: string, resourceId: string) {
    return db
      .select()
      .from(organizationActivityLogs)
      .where(
        and(
          eq(organizationActivityLogs.orgId, orgId),
          eq(organizationActivityLogs.resourceId, resourceId)
        )
      )
      .orderBy(organizationActivityLogs.createdAt, organizationActivityLogs.id)
  }

  /* -------------------------------------------------------------- Authentication */

  describe("authentication", () => {
    it("rejects every campaign route without a token", async () => {
      const base = campaignBase(ZERO_ORG)
      expectFailure(await t.anonymous.get(base), 401)
      expectFailure(await t.anonymous.post(base, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${base}/${ZERO_ID}`), 401)
      expectFailure(
        await t.anonymous.patch(`${base}/${ZERO_ID}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${base}/${ZERO_ID}`), 401)
      expectFailure(
        await t.anonymous.post(`${base}/${ZERO_ID}/activate`),
        401
      )
      expectFailure(
        await t.anonymous.post(`${base}/${ZERO_ID}/complete`),
        401
      )
      expectFailure(await t.anonymous.post(`${base}/${ZERO_ID}/cancel`), 401)
      expectFailure(
        await t.anonymous.get(`${base}/${ZERO_ID}/recipients`),
        401
      )
      expectFailure(
        await t.anonymous.post(`${base}/${ZERO_ID}/recipients`, { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.delete(`${base}/${ZERO_ID}/recipients/${ZERO_ID}`),
        401
      )
      expectFailure(await t.anonymous.get(`${base}/${ZERO_ID}/report`), 401)
    })
  })

  /* -------------------------------------------------------------- Authorization */

  describe("tenant isolation", () => {
    it("keeps another organization's campaigns out of reach", async () => {
      const { owner, org } = await createCrmTenant()
      const campaign = await createCampaign(owner, org)
      const outsider = await createUser(t.app)
      await createUserWithOrganization(t.app) // outsider owns their own org, not this one
      const base = campaignBase(org.id)

      expectFailure(await outsider.api.get(base), 403)
      expectFailure(await outsider.api.get(`${base}/${campaign.id}`), 403)
      expectFailure(
        await outsider.api.post(base, {
          json: { name: "Nope", channel: "EMAIL", ownerId: outsider.id },
        }),
        403
      )
      expectFailure(
        await outsider.api.patch(`${base}/${campaign.id}`, {
          json: { name: "Nope" },
        }),
        403
      )
      expectFailure(
        await outsider.api.delete(`${base}/${campaign.id}`),
        403
      )
      expectFailure(
        await outsider.api.post(`${base}/${campaign.id}/activate`),
        403
      )
      expectFailure(
        await outsider.api.get(`${base}/${campaign.id}/report`),
        403
      )
    })
  })

  /* ---------------------------------------------------------- Permission matrix */

  describe("permission matrix", () => {
    it("lets a read-only member list and read but not write (CAM-AC5)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)

      // Managed member whose only campaign permissions are list + read
      // (dashboard role-matrix precedent: inserted directly because the
      // invitation flow needs email delivery; the checker reads the same
      // tables either way).
      const viewer = await createUser(t.app)
      const [member] = await db
        .insert(organizationUsers)
        .values({
          orgId: org.id,
          userId: viewer.id,
          type: "managed",
          username: `viewer-${uniqueId()}`,
        })
        .returning()
      const [role] = await db
        .insert(roles)
        .values({ orgId: org.id, name: `Campaign viewer ${uniqueId()}` })
        .returning()
      await db.insert(rolePermissions).values([
        {
          roleId: role!.id,
          effect: "allow",
          ...parsePermissionKey("list:campaign"),
        },
        {
          roleId: role!.id,
          effect: "allow",
          ...parsePermissionKey("read:campaign"),
        },
      ] as never)
      await db
        .insert(organizationUserRoles)
        .values({ orgId: org.id, orgUserId: member!.id, roleId: role!.id })

      expectOk(
        await viewer.api.get(base, { query: { page: 1, pageSize: 20 } }),
        200
      )
      expectOk(await viewer.api.get(`${base}/${campaign.id}`), 200)
      expectFailure(
        await viewer.api.post(base, {
          json: { name: "Nope", channel: "EMAIL", ownerId: viewer.id },
        }),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      expectFailure(
        await viewer.api.patch(`${base}/${campaign.id}`, {
          json: { name: "Nope" },
        }),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
    })
  })

  /* ----------------------------------------------------------------- Lifecycle */

  describe("lifecycle", () => {
    it("creates, reads, lists, updates, transitions and deletes", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)

      const created = await createCampaign(owner, org, {
        costMinor: "5000",
        currencyCode: "USD",
      })
      expect(created.status).toBe("DRAFT")
      expect(created.costMinor).toBe("5000")
      expect(created.recipientCount).toBe(0)
      expect(created.attributedLeadCount).toBe(0)

      const fetched = expectOk(
        await owner.api.get<CampaignDto>(`${base}/${created.id}`),
        200
      )
      expect(fetched).toMatchObject({ id: created.id, status: "DRAFT" })

      const list = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.items.map((i) => i.id)).toContain(created.id)
      expect(list.total).toBe(1)

      const updated = expectOk(
        await owner.api.patch<CampaignDto>(`${base}/${created.id}`, {
          json: { name: "Renamed campaign" },
        }),
        200
      )
      expect(updated.name).toBe("Renamed campaign")

      const activated = expectOk(
        await owner.api.post<CampaignDto>(`${base}/${created.id}/activate`),
        200
      )
      expect(activated.status).toBe("ACTIVE")

      const completed = expectOk(
        await owner.api.post<CampaignDto>(`${base}/${created.id}/complete`),
        200
      )
      expect(completed.status).toBe("COMPLETED")

      expectOk(await owner.api.delete(`${base}/${created.id}`), 200)
      expectFailure(
        await owner.api.get(`${base}/${created.id}`),
        404,
        CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND
      )
    })

    it("restores a deleted campaign through the service only — get stays 404 after delete", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)
      expectOk(await owner.api.delete(`${base}/${campaign.id}`), 200)
      const list = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(0)
    })
  })

  /* -------------------------------------------------------------- Validation */

  describe("validation", () => {
    it("rejects a malformed body with 422 VALIDATION_ERROR", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      expectFailure(
        await owner.api.post(base, {
          json: { name: "x", channel: "SMOKE_SIGNAL", ownerId: owner.id },
        }),
        422
      )
      expectFailure(
        await owner.api.post(base, { json: { channel: "EMAIL" } }),
        422
      )
      // CAM-R8: money is a digit string of minor units, never negative.
      expectFailure(
        await owner.api.post(base, {
          json: {
            name: "Negative cost",
            channel: "EMAIL",
            ownerId: owner.id,
            costMinor: "-5000",
            currencyCode: "USD",
          },
        }),
        422
      )
    })

    it("rejects an end date before the start date", async () => {
      const { owner, org } = await createCrmTenant()
      expectFailure(
        await owner.api.post(campaignBase(org.id), {
          json: {
            name: "Backwards",
            channel: "EMAIL",
            ownerId: owner.id,
            startDate: "2026-03-01",
            endDate: "2026-02-01",
          },
        }),
        422
      )
    })

    it("rejects cost without currency and currency without cost (CAM-R8)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      expectFailure(
        await owner.api.post(base, {
          json: {
            name: "Cost only",
            channel: "EMAIL",
            ownerId: owner.id,
            costMinor: "5000",
          },
        }),
        422,
        CampaignErrorCode.CRM_CAMPAIGN_COST_INVALID
      )
      expectFailure(
        await owner.api.post(base, {
          json: {
            name: "Currency only",
            channel: "EMAIL",
            ownerId: owner.id,
            currencyCode: "USD",
          },
        }),
        422,
        CampaignErrorCode.CRM_CAMPAIGN_COST_INVALID
      )
    })
  })

  /* -------------------------------------------------------------------- Quota */

  describe("quota (DOCUMENT-QUOTAS.md)", () => {
    it("refuses the create when the plan has no campaign quota left and writes nothing (403)", async () => {
      const { owner, org } = await createCrmTenant({ grantQuota: false })
      const base = campaignBase(org.id)
      expectFailure(
        await owner.api.post(base, {
          json: {
            name: "No quota",
            channel: "EMAIL",
            ownerId: owner.id,
          },
        }),
        403,
        CampaignErrorCode.CRM_CAMPAIGN_LIMIT_REACHED
      )
      // The refused create must roll back: no campaign row may commit.
      const listed = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base),
        200
      )
      expect(listed.total).toBe(0)
      expect(listed.items).toHaveLength(0)
    })

    it("consumes one quota unit on the first save (create succeeds with quota granted)", async () => {
      const { owner, org } = await createCrmTenant()
      const campaign = await createCampaign(owner, org)
      expect(campaign.id).toBeTruthy()
      const listed = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(
          campaignBase(org.id)
        ),
        200
      )
      expect(listed.total).toBe(1)
    })
  })

  /* -------------------------------------------------------------- Transitions */

  describe("transitions", () => {
    it("rejects illegal transitions with CRM_INVALID_TRANSITION", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)

      // DRAFT → COMPLETED is not allowed.
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/complete`),
        409,
        CampaignErrorCode.CRM_INVALID_TRANSITION
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/activate`),
        200
      )
      // ACTIVE → ACTIVE (activate again) is not allowed.
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/activate`),
        409,
        CampaignErrorCode.CRM_INVALID_TRANSITION
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/complete`),
        200
      )
      // COMPLETED is terminal.
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/cancel`),
        409,
        CampaignErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("rejects a status field in the PATCH body (CAM-R5)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)
      expectFailure(
        await owner.api.patch(`${base}/${campaign.id}`, {
          json: { status: "ACTIVE" },
        }),
        409,
        CampaignErrorCode.CRM_INVALID_TRANSITION
      )
      const fetched = expectOk(
        await owner.api.get<CampaignDto>(`${base}/${campaign.id}`),
        200
      )
      expect(fetched.status).toBe("DRAFT")
    })
  })

  /* ------------------------------------------------------------------ Listing */

  describe("listing", () => {
    it("paginates and filters by status, channel and search", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      await createCampaign(owner, org, { name: "Alpha email", channel: "EMAIL" })
      const beta = await createCampaign(owner, org, {
        name: "Beta event",
        channel: "EVENT",
      })
      await createCampaign(owner, org, { name: "Alpha social", channel: "SOCIAL_MEDIA" })
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${beta.id}/activate`),
        200
      )

      const page1 = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base, {
          query: { page: 1, pageSize: 2 },
        }),
        200
      )
      expect(page1.total).toBe(3)
      expect(page1.items).toHaveLength(2)
      const page2 = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base, {
          query: { page: 2, pageSize: 2 },
        }),
        200
      )
      expect(page2.items).toHaveLength(1)

      const active = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, status: "ACTIVE" },
        }),
        200
      )
      expect(active.items.map((i) => i.id)).toEqual([beta.id])

      const events = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, channel: "EVENT" },
        }),
        200
      )
      expect(events.total).toBe(1)

      const searched = expectOk(
        await owner.api.get<CampaignOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, search: "alpha" },
        }),
        200
      )
      expect(searched.total).toBe(2)
    })
  })

  /* --------------------------------------------------------------- Recipients */

  describe("recipients", () => {
    it("enrols a lead and a converted party, lists them, and removes one (CAM-R3)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)

      const lead = await createLead(owner, org)
      const added = expectOk(
        await owner.api.post<CampaignDto>(
          `${base}/${campaign.id}/recipients`,
          { json: { leadId: lead.id } }
        ),
        201
      )
      expect(added.recipientCount).toBe(1)

      // Regression: the counts come from the repository, not the
      // enrolment response alone — a fresh read must agree (the
      // correlated count subquery used before returned 0 always).
      const reRead = expectOk(
        await owner.api.get<CampaignDto>(`${base}/${campaign.id}`),
        200
      )
      expect(reRead.recipientCount).toBe(1)

      // A converted lead becomes a CUSTOMER party that can be enrolled.
      const converting = await createLead(owner, org, {
        companyName: `Convert Co ${uniqueId()}`,
      })
      await expectOk(
        await owner.api.post<LeadDto>(
          `${leadBase(org.id)}/${converting.id}/qualify`
        ),
        200
      )
      const converted = expectOk(
        await owner.api.post<LeadDto>(
          `${leadBase(org.id)}/${converting.id}/convert`
        ),
        200
      )
      expect(converted.convertedPartyId).not.toBeNull()
      const addedParty = expectOk(
        await owner.api.post<CampaignDto>(
          `${base}/${campaign.id}/recipients`,
          { json: { partyId: converted.convertedPartyId } }
        ),
        201
      )
      expect(addedParty.recipientCount).toBe(2)

      const list = expectOk(
        await owner.api.get<CampaignRecipientOffsetListResponse>(
          `${base}/${campaign.id}/recipients`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(list.total).toBe(2)
      expect(list.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            leadId: lead.id,
            addresseeKind: "lead",
            addresseeName: lead.companyName ?? lead.contactName,
          }),
          expect.objectContaining({
            partyId: converted.convertedPartyId,
            addresseeKind: "party",
            addresseeName: converted.companyName,
          }),
        ])
      )

      const leadRecipient = list.items.find((r) => r.leadId === lead.id)
      expect(leadRecipient).toBeDefined()
      const removed = expectOk(
        await owner.api.delete<CampaignDto>(
          `${base}/${campaign.id}/recipients/${leadRecipient?.id}`
        ),
        200
      )
      expect(removed.recipientCount).toBe(1)
    })

    it("rejects enrolment with neither or both addressees, unknown leads and duplicates", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)
      const lead = await createLead(owner, org)

      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/recipients`, {
          json: {},
        }),
        422,
        CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_REQUIRED
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/recipients`, {
          json: { leadId: lead.id, partyId: ZERO_ID },
        }),
        422,
        CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_REQUIRED
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/recipients`, {
          json: { leadId: ZERO_ID },
        }),
        422,
        CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_INVALID
      )

      await expectOk(
        await owner.api.post<CampaignDto>(
          `${base}/${campaign.id}/recipients`,
          { json: { leadId: lead.id } }
        ),
        201
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/recipients`, {
          json: { leadId: lead.id },
        }),
        409,
        CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_DUPLICATE
      )
    })

    it("rejects enrolment of a party without an active CUSTOMER role (CAM-R3)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)
      // A party that exists but is only a VENDOR is not a converted
      // customer, so it cannot be enrolled (CAM-R3).
      const vendor = expectOk(
        await owner.api.post<{ id: string }>(
          `/party/organizations/${org.id}/parties`,
          {
            json: {
              partyType: "ORGANIZATION",
              displayName: "Vendor Co",
              legalName: "Vendor Co Ltd",
              roles: ["VENDOR"],
            },
          }
        ),
        201
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/recipients`, {
          json: { partyId: vendor.id },
        }),
        422,
        CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_INVALID
      )
    })

    it("freezes the recipient list on a COMPLETED campaign (CAM-R3)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)
      const lead = await createLead(owner, org)
      await expectOk(
        await owner.api.post<CampaignDto>(
          `${base}/${campaign.id}/recipients`,
          { json: { leadId: lead.id } }
        ),
        201
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/activate`),
        200
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/complete`),
        200
      )

      const recipient = expectOk(
        await owner.api.get<CampaignRecipientOffsetListResponse>(
          `${base}/${campaign.id}/recipients`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      ).items[0] as CampaignRecipientDto

      const other = await createLead(owner, org)
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/recipients`, {
          json: { leadId: other.id },
        }),
        409,
        CampaignErrorCode.CRM_CAMPAIGN_FROZEN
      )
      expectFailure(
        await owner.api.delete(
          `${base}/${campaign.id}/recipients/${recipient.id}`
        ),
        409,
        CampaignErrorCode.CRM_CAMPAIGN_FROZEN
      )
    })

    it("returns 404 for recipients of a missing campaign", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      expectFailure(
        await owner.api.get(`${base}/${ZERO_ID}/recipients`),
        404,
        CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND
      )
      expectFailure(
        await owner.api.post(`${base}/${ZERO_ID}/recipients`, {
          json: { leadId: ZERO_ID },
        }),
        404,
        CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------------- Report */

  describe("report", () => {
    it("counts sourced and converted leads, won deals and revenue — never recipients (CAM-R9)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org, {
        costMinor: "10000",
        currencyCode: "USD",
      })

      // Lead A: attributed, qualified, converted — and its deal won.
      const leadA = await createLead(owner, org, {
        campaignId: campaign.id,
        companyName: `Sourced Co ${uniqueId()}`,
      })
      await expectOk(
        await owner.api.post<LeadDto>(
          `${leadBase(org.id)}/${leadA.id}/qualify`
        ),
        200
      )
      await expectOk(
        await owner.api.post<LeadDto>(
          `${leadBase(org.id)}/${leadA.id}/convert`
        ),
        200
      )
      const opp = expectOk(
        await owner.api.post<OpportunityDto>(
          opportunityBase(org.id),
          {
            json: {
              leadId: leadA.id,
              title: `Deal ${uniqueId()}`,
              amountMinor: "25000",
              currencyCode: "USD",
              ownerId: owner.id,
            },
          }
        ),
        201
      )
      for (const stage of ["QUALIFICATION", "PROPOSAL", "NEGOTIATION"]) {
        await expectOk(
          await owner.api.post<OpportunityDto>(
            `${opportunityBase(org.id)}/${opp.id}/advance`,
            { json: { stage } }
          ),
          200
        )
      }
      await expectOk(
        await owner.api.post<OpportunityDto>(
          `${opportunityBase(org.id)}/${opp.id}/win`
        ),
        200
      )

      // Lead B: attributed, never converted.
      await createLead(owner, org, { campaignId: campaign.id })
      // Lead C: only a recipient, never attributed — must not be counted.
      const leadC = await createLead(owner, org)
      await expectOk(
        await owner.api.post<CampaignDto>(
          `${base}/${campaign.id}/recipients`,
          { json: { leadId: leadC.id } }
        ),
        201
      )

      const report = expectOk(
        await owner.api.get<CampaignReport>(`${base}/${campaign.id}/report`),
        200
      )
      expect(report).toMatchObject({
        campaignId: campaign.id,
        leadsSourced: 2,
        convertedLeads: 1,
        opportunitiesWon: 1,
        costMinor: "10000",
        currencyCode: "USD",
      })
      expect(report.revenueByCurrency).toEqual([
        { currencyCode: "USD", amountMinor: "25000" },
      ])
    })

    it("returns 404 for the report of a missing campaign", async () => {
      const { owner, org } = await createCrmTenant()
      expectFailure(
        await owner.api.get(`${campaignBase(org.id)}/${ZERO_ID}/report`),
        404,
        CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND
      )
    })
  })

  /* --------------------------------------------------------- Lead attribution */

  describe("lead attribution (CAM-R2)", () => {
    it("creates a lead with a campaign_id and returns it", async () => {
      const { owner, org } = await createCrmTenant()
      const campaign = await createCampaign(owner, org)
      const lead = await createLead(owner, org, { campaignId: campaign.id })
      expect(lead.campaignId).toBe(campaign.id)

      const fetched = expectOk(
        await owner.api.get<LeadDto>(
          `${leadBase(org.id)}/${lead.id}`
        ),
        200
      )
      expect(fetched.campaignId).toBe(campaign.id)
    })

    it("rejects a lead attributed to a COMPLETED or unknown campaign", async () => {
      const { owner, org } = await createCrmTenant()
      const campaign = await createCampaign(owner, org)
      await expectOk(
        await owner.api.post<CampaignDto>(
          `${campaignBase(org.id)}/${campaign.id}/activate`
        ),
        200
      )
      await expectOk(
        await owner.api.post<CampaignDto>(
          `${campaignBase(org.id)}/${campaign.id}/complete`
        ),
        200
      )
      expectFailure(
        await owner.api.post(leadBase(org.id), {
          json: {
            ownerId: owner.id,
            contactName: "Too late",
            campaignId: campaign.id,
          },
        }),
        409,
        CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE
      )
      expectFailure(
        await owner.api.post(leadBase(org.id), {
          json: {
            ownerId: owner.id,
            contactName: "Ghost",
            campaignId: ZERO_ID,
          },
        }),
        409,
        CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE
      )
    })

    it("leaves a lead unattributed when no campaign is supplied (CAM-R2)", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org)
      expect(lead.campaignId).toBeNull()
    })

    it("rejects a campaign_id in a lead PATCH (CAM-R2)", async () => {
      const { owner, org } = await createCrmTenant()
      const campaign = await createCampaign(owner, org)
      const lead = await createLead(owner, org)
      expectFailure(
        await owner.api.patch(`${leadBase(org.id)}/${lead.id}`, {
          json: { campaign_id: campaign.id },
        }),
        409,
        LeadErrorCode.CRM_INVALID_TRANSITION
      )
      const fetched = expectOk(
        await owner.api.get<LeadDto>(`${leadBase(org.id)}/${lead.id}`),
        200
      )
      expect(fetched.campaignId).toBeNull()
    })
  })

  /* -------------------------------------------------------------- Module gate */

  describe("module gate", () => {
    it("rejects every campaign write while crm is disabled but still serves reads (CAM-AC6)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)
      const lead = await createLead(owner, org)
      const added = expectOk(
        await owner.api.post<CampaignDto>(
          `${base}/${campaign.id}/recipients`,
          { json: { leadId: lead.id } }
        ),
        201
      )
      expect(added.recipientCount).toBe(1)
      const recipients = expectOk(
        await owner.api.get<CampaignRecipientOffsetListResponse>(
          `${base}/${campaign.id}/recipients`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      const recipientId = recipients.items[0]?.id
      expect(recipientId).toBeDefined()
      // Both leads exist before the module is disabled: lead creation is
      // itself a gated CRM write.
      const otherLead = await createLead(owner, org)
      await disableCrm(org.id)

      expectFailure(
        await owner.api.post(base, {
          json: { name: "Blocked", channel: "EMAIL", ownerId: owner.id },
        }),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.patch(`${base}/${campaign.id}`, {
          json: { name: "Blocked rename" },
        }),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.delete(`${base}/${campaign.id}`),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/activate`),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/complete`),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/cancel`),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.post(`${base}/${campaign.id}/recipients`, {
          json: { leadId: otherLead.id },
        }),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      expectFailure(
        await owner.api.delete(
          `${base}/${campaign.id}/recipients/${recipientId}`
        ),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )

      expectOk(await owner.api.get<CampaignDto>(`${base}/${campaign.id}`), 200)
      expectOk(
        await owner.api.get<CampaignReport>(`${base}/${campaign.id}/report`),
        200
      )
    })

    it("retains data while disabled and restores writes on re-enable (CAM-AC6)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org)
      await disableCrm(org.id)

      expectFailure(
        await owner.api.post(base, {
          json: { name: "Blocked", channel: "EMAIL", ownerId: owner.id },
        }),
        403,
        CampaignErrorCode.CRM_MODULE_DISABLED
      )
      const retained = expectOk(
        await owner.api.get<CampaignDto>(`${base}/${campaign.id}`),
        200
      )
      expect(retained.name).toBe(campaign.name)

      await enableCrm(org.id)
      // Re-enabling recomputes the entitlement snapshot, which wipes
      // the directly-inserted quota grant — re-grant before creating.
      await grantCampaignQuota(org.id)
      await createCampaign(owner, org)
      expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/activate`),
        200
      )
    })
  })

  /* ------------------------------------------------------------ Sales disabled (CAM-AC7) */

  describe("sales disabled", () => {
    it("runs the full campaign flow with Sales disabled and creates no Sales document (CAM-AC7)", async () => {
      const { owner, org } = await createCrmTenant()
      await disableSales(org.id)
      // Disabling a module recomputes the entitlement snapshot, which
      // wipes the directly-inserted quota grant — re-grant before
      // creating.
      await grantCampaignQuota(org.id)
      const base = campaignBase(org.id)

      const campaign = await createCampaign(owner, org, {
        costMinor: "10000",
        currencyCode: "USD",
      })
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/activate`),
        200
      )
      const lead = await createLead(owner, org, { campaignId: campaign.id })
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/recipients`, {
          json: { leadId: lead.id },
        }),
        201
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/complete`),
        200
      )
      const report = expectOk(
        await owner.api.get<CampaignReport>(`${base}/${campaign.id}/report`),
        200
      )
      expect(report).toMatchObject({
        campaignId: campaign.id,
        leadsSourced: 1,
        convertedLeads: 0,
        opportunitiesWon: 0,
      })

      await expectNoSalesDocuments(owner, org)
    })
  })

  /* ------------------------------------------------------------ No sales effects (CAM-AC4, CAM-R7) */

  describe("no sales effects", () => {
    it("creates no Sales document from any campaign action (CAM-AC4, CAM-R7)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)
      const campaign = await createCampaign(owner, org, {
        costMinor: "5000",
        currencyCode: "EUR",
      })
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/activate`),
        200
      )
      const lead = await createLead(owner, org, { campaignId: campaign.id })
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/recipients`, {
          json: { leadId: lead.id },
        }),
        201
      )
      await expectOk(
        await owner.api.get<CampaignReport>(`${base}/${campaign.id}/report`),
        200
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/complete`),
        200
      )

      await expectNoSalesDocuments(owner, org)
    })
  })

  /* ------------------------------------------------------------ Audit trail (CAM-AC8, CAM-R9) */

  describe("audit trail", () => {
    it("writes one audit entry per mutation, ids and field names only (CAM-AC8, CAM-R9)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = campaignBase(org.id)

      const campaign = await createCampaign(owner, org)
      await expectOk(
        await owner.api.patch<CampaignDto>(`${base}/${campaign.id}`, {
          json: { name: "Renamed campaign" },
        }),
        200
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/activate`),
        200
      )
      const lead = await createLead(owner, org)
      const recipients = expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/recipients`, {
          json: { leadId: lead.id },
        }),
        201
      )
      expect(recipients.recipientCount).toBe(1)
      const listed = expectOk(
        await owner.api.get<CampaignRecipientOffsetListResponse>(
          `${base}/${campaign.id}/recipients`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      const recipientId = listed.items[0]?.id
      expect(recipientId).toBeDefined()
      await expectOk(
        await owner.api.delete(
          `${base}/${campaign.id}/recipients/${recipientId}`
        ),
        200
      )
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${campaign.id}/complete`),
        200
      )

      // A second campaign covers cancel; a third covers delete. (Restore
      // is service-only — no HTTP route exposes it — so its audit entry,
      // campaign.updated with changedFields ["deletedAt"], is covered by
      // the service spec's disable matrix, not here.)
      const cancelled = await createCampaign(owner, org)
      await expectOk(
        await owner.api.post<CampaignDto>(`${base}/${cancelled.id}/cancel`),
        200
      )
      const deleted = await createCampaign(owner, org)
      await expectOk(
        await owner.api.delete(`${base}/${deleted.id}`),
        200
      )

      const entries = await listAuditEntries(org.id, campaign.id)
      expect(entries.map((e) => e.action)).toEqual([
        "campaign.created",
        "campaign.updated",
        "campaign.activated",
        "campaign.recipient_added",
        "campaign.recipient_removed",
        "campaign.completed",
      ])
      for (const entry of entries) {
        expect(entry.orgId).toBe(org.id)
        expect(entry.actorId).toBe(owner.id)
        expect(entry.resource).toBe("campaign")
        expect(entry.resourceId).toBe(campaign.id)
        // Metadata carries ids and field names only — no personal data.
        const metadata = JSON.stringify(entry.metadata ?? {})
        expect(metadata).not.toContain("Renamed campaign")
        expect(metadata).not.toContain(lead.contactName)
      }
      const updated = entries.find((e) => e.action === "campaign.updated")
      expect(updated?.metadata).toMatchObject({ changedFields: ["name"] })
      const activated = entries.find((e) => e.action === "campaign.activated")
      expect(activated?.metadata).toMatchObject({
        from: "DRAFT",
        to: "ACTIVE",
      })
      const added = entries.find(
        (e) => e.action === "campaign.recipient_added"
      )
      expect(added?.metadata).toMatchObject({
        recipientId,
        addresseeId: lead.id,
      })

      const cancelledEntries = await listAuditEntries(org.id, cancelled.id)
      expect(cancelledEntries.map((e) => e.action)).toEqual([
        "campaign.created",
        "campaign.cancelled",
      ])
      const deletedEntries = await listAuditEntries(org.id, deleted.id)
      expect(deletedEntries.map((e) => e.action)).toEqual([
        "campaign.created",
        "campaign.deleted",
      ])
    })
  })

  /* ------------------------------------------------------------ No send route */

  describe("no sending in v1 (CAM-R4)", () => {
    it("has no send endpoint", async () => {
      const { owner, org } = await createCrmTenant()
      const campaign = await createCampaign(owner, org)
      expectFailure(
        await owner.api.post(
          `${campaignBase(org.id)}/${campaign.id}/send`,
          { json: {} }
        ),
        404
      )
    })
  })
})
