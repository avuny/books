import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import type {
  LeadConversionReport,
  LeadDto,
  LeadOffsetListResponse,
} from "@avuny/contracts/lead"
import { LeadErrorCode } from "@avuny/contracts/lead"
import type { OptionListResponse } from "@avuny/contracts"
import type { PartyDto } from "@avuny/contracts/party"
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

describe("lead routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /**
   * Fresh tenant with the `crm` module enabled. Since #1919 a fresh org starts on Pro, which
   * includes crm, so these tests set the state they test rather than inheriting it.
   */
  async function createCrmTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableCrm(org.id)
    return { owner, org }
  }

  function leadBase(orgId: string): string {
    return `/lead/organizations/${orgId}/crm/leads`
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

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every lead route without a token", async () => {
      const base = leadBase(ZERO_ORG)
      const leadId = randomUUID()
      expectFailure(await t.anonymous.get(base), 401)
      expectFailure(await t.anonymous.get(`${base}/options`), 401)
      expectFailure(
        await t.anonymous.get(`${base}/reports/conversion-rate`),
        401
      )
      expectFailure(await t.anonymous.post(base, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${base}/${leadId}`), 401)
      expectFailure(
        await t.anonymous.patch(`${base}/${leadId}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${base}/${leadId}`), 401)
      expectFailure(await t.anonymous.post(`${base}/${leadId}/qualify`), 401)
      expectFailure(
        await t.anonymous.post(`${base}/${leadId}/disqualify`, {
          json: { reason: "x" },
        }),
        401
      )
      expectFailure(await t.anonymous.post(`${base}/${leadId}/convert`), 401)
      expectFailure(await t.anonymous.post(`${base}/${leadId}/reopen`), 401)
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createCrmTenant()
      const outsider = await createUser(t.app)
      const lead = await createLead(owner, org)
      const base = leadBase(org.id)

      // Reads: 403 (the permission check runs before any data is touched).
      expectFailure(await outsider.api.get(base), 403)
      expectFailure(await outsider.api.get(`${base}/options`), 403)
      expectFailure(await outsider.api.get(`${base}/${lead.id}`), 403)

      // Writes: 403, including lifecycle transitions.
      expectFailure(
        await outsider.api.post(base, {
          json: { ownerId: outsider.id, contactName: "Nope" },
        }),
        403
      )
      expectFailure(
        await outsider.api.patch(`${base}/${lead.id}`, {
          json: { contactName: "Nope" },
        }),
        403
      )
      expectFailure(await outsider.api.delete(`${base}/${lead.id}`), 403)
      expectFailure(await outsider.api.post(`${base}/${lead.id}/qualify`), 403)
      expectFailure(
        await outsider.api.post(`${base}/${lead.id}/disqualify`, {
          json: { reason: "spam" },
        }),
        403
      )
      expectFailure(await outsider.api.post(`${base}/${lead.id}/convert`), 403)
      expectFailure(await outsider.api.post(`${base}/${lead.id}/reopen`), 403)
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while crm is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes crm, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createCrmTenant()
      await disableCrm(org.id)
      const base = leadBase(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: { ownerId: owner.id, contactName: "Locked Out" },
        }),
        403,
        LeadErrorCode.CRM_MODULE_DISABLED
      )

      // Reads are NOT gated: data stays readable while disabled.
      const list = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(0)
    })

    it("retains data while disabled and restores writes on re-enable (LEAD-AC6)", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org)
      const base = leadBase(org.id)

      await disableCrm(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: { ownerId: owner.id, contactName: "Still Locked" },
        }),
        403,
        LeadErrorCode.CRM_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${base}/${lead.id}/qualify`),
        403,
        LeadErrorCode.CRM_MODULE_DISABLED
      )

      // Reads stay open and see the exact prior rows.
      const fetched = expectOk(
        await owner.api.get<LeadDto>(`${base}/${lead.id}`),
        200
      )
      expect(fetched).toMatchObject({
        id: lead.id,
        contactName: lead.contactName,
        status: "NEW",
      })

      // Re-enable restores the exact prior state: same row, writes work.
      await enableCrm(org.id)
      const updated = expectOk(
        await owner.api.patch<LeadDto>(`${base}/${lead.id}`, {
          json: { contactName: "Ada Re-enabled" },
        }),
        200
      )
      expect(updated.contactName).toBe("Ada Re-enabled")
    })
  })

  /* ------------------------------------------------------------------ Sales disabled (LEAD-AC7) */
  describe("sales disabled", () => {
    it("runs create → qualify → convert with Sales disabled and creates no Sales document (LEAD-AC7)", async () => {
      const { owner, org } = await createCrmTenant()
      await disableSales(org.id)
      const base = leadBase(org.id)

      const lead = await createLead(owner, org)
      await expectOk(
        await owner.api.post<LeadDto>(`${base}/${lead.id}/qualify`),
        200
      )
      const converted = expectOk(
        await owner.api.post<LeadDto>(`${base}/${lead.id}/convert`),
        200
      )
      expect(converted.status).toBe("CONVERTED")
      expect(converted.convertedPartyId).not.toBeNull()

      // No Sales document exists for the org after the full Lead flow.
      // Note: the sales-invoices list returns `{ items }` with no `total`
      // (SalesInvoiceListResponseSchema), unlike sales-orders — assert on
      // the array length.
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
    })
  })

  /* ------------------------------------------------------------------ Conversion report (LP4-01) */
  describe("conversion report", () => {
    it("matches live crm_leads counts by source and period (LP4-01)", async () => {
      const { owner, org } = await createCrmTenant()
      const base = leadBase(org.id)
      const reportBase = `${base}/reports/conversion-rate`

      const convertedWebsite = await createLead(owner, org, {
        source: "WEBSITE",
      })
      const disqualifiedWebsite = await createLead(owner, org, {
        source: "WEBSITE",
      })
      const convertedReferral = await createLead(owner, org, {
        source: "REFERRAL",
      })
      await createLead(owner, org, { source: "WEBSITE" })

      for (const lead of [convertedWebsite, convertedReferral]) {
        await expectOk(
          await owner.api.post<LeadDto>(`${base}/${lead.id}/qualify`),
          200
        )
        await expectOk(
          await owner.api.post<LeadDto>(`${base}/${lead.id}/convert`),
          200
        )
      }
      await expectOk(
        await owner.api.post<LeadDto>(
          `${base}/${disqualifiedWebsite.id}/disqualify`,
          { json: { reason: "No budget" } }
        ),
        200
      )

      const report = expectOk(
        await owner.api.get<LeadConversionReport>(reportBase),
        200
      )
      expect(report.total).toEqual({ converted: 2, disqualified: 1, rate: 2 / 3 })
      expect(report.bySource).toEqual([
        { source: "REFERRAL", converted: 1, disqualified: 0, rate: 1 },
        { source: "WEBSITE", converted: 1, disqualified: 1, rate: 0.5 },
      ])

      // The report agrees with the live list counts.
      const convertedList = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, status: "CONVERTED" },
        }),
        200
      )
      expect(convertedList.total).toBe(report.total.converted)

      // A period before any lead existed reports zero outcomes, null rate.
      const empty = expectOk(
        await owner.api.get<LeadConversionReport>(reportBase, {
          query: { from: "2000-01-01", to: "2000-01-31" },
        }),
        200
      )
      expect(empty.total).toEqual({ converted: 0, disqualified: 0, rate: null })
      expect(empty.bySource).toEqual([])

      // Source filter narrows to that source only.
      const website = expectOk(
        await owner.api.get<LeadConversionReport>(reportBase, {
          query: { source: "WEBSITE" },
        }),
        200
      )
      expect(website.total).toEqual({
        converted: 1,
        disqualified: 1,
        rate: 0.5,
      })
      expect(website.bySource).toEqual([
        { source: "WEBSITE", converted: 1, disqualified: 1, rate: 0.5 },
      ])

      // An invalid period is a 422, not a report.
      await expectFailure(
        await owner.api.get(reportBase, {
          query: { from: "2026-02-01", to: "2026-01-01" },
        }),
        422
      )
    })

    it("rejects the report without a token and for an outsider (LP4-01)", async () => {
      const { owner, org } = await createCrmTenant()
      const outsider = await createUser(t.app)
      const reportBase = `${leadBase(org.id)}/reports/conversion-rate`

      expectFailure(await t.anonymous.get(reportBase), 401)
      expectFailure(await outsider.api.get(reportBase), 403)
      // The owner can read it (even with no outcomes yet).
      const report = expectOk(
        await owner.api.get<LeadConversionReport>(reportBase),
        200
      )
      expect(report.total.rate).toBeNull()
    })
  })

  /* ------------------------------------------------------------------ Lifecycle */
  describe("lifecycle", () => {
    it("creates, reads, lists, options, updates, deletes, then 404s", async () => {
      const { owner, org } = await createCrmTenant()
      const base = leadBase(org.id)
      const id = uniqueId()

      const created = expectOk(
        await owner.api.post<LeadDto>(base, {
          json: {
            ownerId: owner.id,
            companyName: `Acme ${id}`,
            contactName: `Ada ${id}`,
            email: `ada-${id}@example.com`,
            source: "WEBSITE",
          },
        }),
        201
      )
      expect(created).toMatchObject({
        orgId: org.id,
        status: "NEW",
        companyName: `Acme ${id}`,
        contactName: `Ada ${id}`,
        convertedPartyId: null,
      })

      const fetched = expectOk(
        await owner.api.get<LeadDto>(`${base}/${created.id}`),
        200
      )
      expect(fetched.id).toBe(created.id)

      const list = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.items.map((l) => l.id)).toContain(created.id)

      const options = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 10 },
        }),
        200
      )
      expect(options.items.map((o) => o.id)).toContain(created.id)
      expect(options.items.find((o) => o.id === created.id)?.name).toBe(
        `Acme ${id}`
      )

      const updated = expectOk(
        await owner.api.patch<LeadDto>(`${base}/${created.id}`, {
          json: { contactName: `Ada Updated ${id}`, phone: "+44 20 7946 0000" },
        }),
        200
      )
      expect(updated.contactName).toBe(`Ada Updated ${id}`)
      expect(updated.phone).toBe("+44 20 7946 0000")

      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(`${base}/${created.id}`),
        200
      )
      expect(deleted.id).toBe(created.id)

      await expectFailure(
        await owner.api.get(`${base}/${created.id}`),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
      const afterDelete = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(afterDelete.items.map((l) => l.id)).not.toContain(created.id)
    })

    it("qualifies a lead that meets the LEAD-R4 bar", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org)
      const qualified = expectOk(
        await owner.api.post<LeadDto>(`${leadBase(org.id)}/${lead.id}/qualify`),
        200
      )
      expect(qualified.status).toBe("QUALIFIED")

      // A second qualify is an invalid transition.
      await expectFailure(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/qualify`),
        409,
        LeadErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("refuses to qualify a lead with no contact channel (LEAD-R4)", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org, { email: null, phone: null })
      await expectFailure(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/qualify`),
        409,
        LeadErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("disqualifies with a reason and reopens back to NEW", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org)
      const base = leadBase(org.id)

      const disqualified = expectOk(
        await owner.api.post<LeadDto>(`${base}/${lead.id}/disqualify`, {
          json: { reason: "Not a fit right now" },
        }),
        200
      )
      expect(disqualified.status).toBe("DISQUALIFIED")
      expect(disqualified.disqualifiedReason).toBe("Not a fit right now")

      // A second disqualify is an invalid transition.
      await expectFailure(
        await owner.api.post(`${base}/${lead.id}/disqualify`, {
          json: { reason: "Again" },
        }),
        409,
        LeadErrorCode.CRM_INVALID_TRANSITION
      )

      const reopened = expectOk(
        await owner.api.post<LeadDto>(`${base}/${lead.id}/reopen`),
        200
      )
      expect(reopened.status).toBe("NEW")
      expect(reopened.disqualifiedReason).toBeNull()

      // Reopen only works from DISQUALIFIED.
      await expectFailure(
        await owner.api.post(`${base}/${lead.id}/reopen`),
        409,
        LeadErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("converts a qualified lead into a CUSTOMER party, exactly once", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org, {
        companyName: `Convert Co ${uniqueId()}`,
      })
      const base = leadBase(org.id)

      // Convert from NEW is not allowed.
      await expectFailure(
        await owner.api.post(`${base}/${lead.id}/convert`),
        409,
        LeadErrorCode.CRM_CONVERSION_REQUIRES_QUALIFIED
      )

      await expectOk(
        await owner.api.post<LeadDto>(`${base}/${lead.id}/qualify`),
        200
      )

      const converted = expectOk(
        await owner.api.post<LeadDto>(`${base}/${lead.id}/convert`),
        200
      )
      expect(converted.status).toBe("CONVERTED")
      expect(converted.convertedPartyId).not.toBeNull()

      // The Party really exists, with the CUSTOMER role active.
      const party = expectOk(
        await owner.api.get<PartyDto>(
          `/party/organizations/${org.id}/parties/${converted.convertedPartyId}`,
          { query: { role: "CUSTOMER" } }
        ),
        200
      )
      expect(party.displayName).toBe(converted.companyName)
      expect(party.roles).toEqual([
        expect.objectContaining({ role: "CUSTOMER", isActive: true }),
      ])

      // A second convert is rejected, not a second Party.
      await expectFailure(
        await owner.api.post(`${base}/${lead.id}/convert`),
        409,
        LeadErrorCode.CRM_LEAD_ALREADY_CONVERTED
      )
    })
  })

  /* ------------------------------------------------------------------ Conflicts & Validation */
  describe("conflicts and validation", () => {
    it("returns 404 CRM_LEAD_NOT_FOUND for unknown ids on every id route", async () => {
      const { owner, org } = await createCrmTenant()
      const base = leadBase(org.id)
      const unknown = randomUUID()

      await expectFailure(
        await owner.api.get(`${base}/${unknown}`),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
      await expectFailure(
        await owner.api.patch(`${base}/${unknown}`, {
          json: { contactName: "x" },
        }),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
      await expectFailure(
        await owner.api.delete(`${base}/${unknown}`),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/qualify`),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/disqualify`, {
          json: { reason: "x" },
        }),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/convert`),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/reopen`),
        404,
        LeadErrorCode.CRM_LEAD_NOT_FOUND
      )
    })

    it("rejects a status field in the update body with 409 (LEAD-R7)", async () => {
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org)
      await expectFailure(
        await owner.api.patch(`${leadBase(org.id)}/${lead.id}`, {
          json: { status: "QUALIFIED" },
        }),
        409,
        LeadErrorCode.CRM_INVALID_TRANSITION
      )
    })

    it("rejects malformed create bodies with 422 VALIDATION_ERROR", async () => {
      const { owner, org } = await createCrmTenant()
      const base = leadBase(org.id)

      // Missing required contactName.
      await expectFailure(
        await owner.api.post(base, { json: { ownerId: owner.id } }),
        422,
        "VALIDATION_ERROR"
      )
      // Unknown source enum value.
      await expectFailure(
        await owner.api.post(base, {
          json: {
            ownerId: owner.id,
            contactName: "Bad Source",
            source: "SMOKE_SIGNAL",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
      // Bad email shape.
      await expectFailure(
        await owner.api.post(base, {
          json: {
            ownerId: owner.id,
            contactName: "Bad Email",
            email: "not-an-email",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })

    it("rejects a missing disqualify reason with 422 VALIDATION_ERROR", async () => {
      // The route schema requires a non-empty reason, so the schema-level
      // 422 fires before the service-level CRM_DISQUALIFY_REASON_REQUIRED
      // (covered by the service unit tests).
      const { owner, org } = await createCrmTenant()
      const lead = await createLead(owner, org)
      await expectFailure(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/disqualify`, {
          json: {},
        }),
        422,
        "VALIDATION_ERROR"
      )
      await expectFailure(
        await owner.api.post(`${leadBase(org.id)}/${lead.id}/disqualify`, {
          json: { reason: "   " },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })
  })

  /* ------------------------------------------------------------------ Listing */
  describe("listing", () => {
    it("paginates, filters by status/owner/source, and searches", async () => {
      const { owner, org } = await createCrmTenant()
      const base = leadBase(org.id)
      const id = uniqueId()

      const first = await createLead(owner, org, {
        contactName: `Zebra ${id}`,
        source: "WEBSITE",
      })
      const second = await createLead(owner, org, {
        contactName: `Apple ${id}`,
        source: "EVENT",
      })
      await expectOk(
        await owner.api.post<LeadDto>(`${base}/${second.id}/qualify`),
        200
      )

      const page1 = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 1 },
        }),
        200
      )
      expect(page1.total).toBe(2)
      expect(page1.items).toHaveLength(1)

      const qualified = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, status: "QUALIFIED" },
        }),
        200
      )
      expect(qualified.total).toBe(1)
      expect(qualified.items[0]?.id).toBe(second.id)

      const bySource = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, source: "WEBSITE" },
        }),
        200
      )
      expect(bySource.total).toBe(1)
      expect(bySource.items[0]?.id).toBe(first.id)

      const searched = expectOk(
        await owner.api.get<LeadOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, search: `zebra ${id}` },
        }),
        200
      )
      expect(searched.total).toBe(1)
      expect(searched.items[0]?.id).toBe(first.id)
    })

    it("cursor-paginates options and searches them", async () => {
      const { owner, org } = await createCrmTenant()
      const base = leadBase(org.id)
      const id = uniqueId()

      const first = await createLead(owner, org, { contactName: `Opt A ${id}` })
      const second = await createLead(owner, org, {
        contactName: `Opt B ${id}`,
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
    it("keeps Org A's lead out of Org B's list, options and get", async () => {
      const { owner: ownerA, org: orgA } = await createCrmTenant()
      const { owner: ownerB, org: orgB } = await createCrmTenant()

      const leadA = await createLead(ownerA, orgA)

      // Owner B cannot read it (403, not 404: existence is not hidden).
      await expectFailure(
        await ownerB.api.get(`${leadBase(orgA.id)}/${leadA.id}`),
        403
      )

      const listB = expectOk(
        await ownerB.api.get<LeadOffsetListResponse>(leadBase(orgB.id), {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(listB.items.map((l) => l.id)).not.toContain(leadA.id)

      const optionsB = expectOk(
        await ownerB.api.get<OptionListResponse>(
          `${leadBase(orgB.id)}/options`,
          {
            query: { limit: 10 },
          }
        ),
        200
      )
      expect(optionsB.items.map((o) => o.id)).not.toContain(leadA.id)
    })
  })
})
